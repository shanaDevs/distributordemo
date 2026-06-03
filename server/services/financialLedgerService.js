const { FinancialLedger, Customer, Route, Ref, SalesOrder, SalesOrderLine, Product } = require('../models');
const { Op } = require('sequelize');
const { sequelize } = require('../config/database');

async function recordEntry(data, transaction = null) {
    const {
        customerId,
        type,
        debit = 0,
        credit = 0,
        referenceId,
        referenceNo,
        description,
        date,
        refId: refIdOverride,
        routeId: routeIdOverride,
    } = data;

    const customer = await Customer.findByPk(customerId, { transaction });
    if (!customer) throw new Error('Customer not found for ledger entry');

    let refId = refIdOverride ?? customer.refId ?? null;
    let routeId = routeIdOverride ?? customer.routeId ?? null;

    // Fall back to sales order ref/route when linked (cement imports often have order.refId set)
    if (referenceId && (refId == null || routeId == null)) {
        const order = await SalesOrder.findByPk(referenceId, {
            attributes: ['refId', 'routeId'],
            transaction,
        });
        if (order) {
            if (refId == null && order.refId) refId = order.refId;
            if (routeId == null && order.routeId) routeId = order.routeId;
        }
    }

    const lastEntry = await FinancialLedger.findOne({
        where: { customerId },
        order: [['id', 'DESC']],
        transaction,
    });

    const currentBalance = lastEntry ? Number(lastEntry.balance) : 0;
    const newBalance = currentBalance + (Number(debit) - Number(credit));

    return FinancialLedger.create({
        date: date || new Date(),
        type,
        referenceId,
        referenceNo,
        customerId,
        refId,
        routeId,
        debit,
        credit,
        balance: newBalance,
        description,
    }, { transaction });
}

async function getLedgerByCustomer(customerId) {
    return FinancialLedger.findAll({
        where: { customerId },
        order: [['date', 'ASC'], ['id', 'ASC']]
    });
}

async function hasInvoiceLedgerEntry(orderId, transaction = null) {
    const existing = await FinancialLedger.findOne({
        where: { referenceId: orderId, type: 'INVOICE' },
        transaction,
    });
    return !!existing;
}

/**
 * Record INVOICE (debit) + optional PAYMENT (credit) for a confirmed sales order.
 * Idempotent: skips if an INVOICE entry already exists for this order.
 */
async function recordSalesOrderLedgerEntries(
    { customerId, orderId, invoiceNo, orderTotal, paidAmount = 0, paymentType = 'CASH', date, refId, routeId },
    transaction = null
) {
    if (!customerId || !orderId) return { recorded: false, reason: 'missing_ids' };

    if (await hasInvoiceLedgerEntry(orderId, transaction)) {
        return { recorded: false, reason: 'already_exists' };
    }

    const total = Number(orderTotal) || 0;
    const paid = Number(paidAmount) || 0;
    const ledgerDate = date || new Date();

    const entryMeta = { refId: refId ?? null, routeId: routeId ?? null };

    await recordEntry({
        customerId,
        type: 'INVOICE',
        debit: total,
        referenceId: orderId,
        referenceNo: invoiceNo,
        description: `Invoice ${invoiceNo}`,
        date: ledgerDate,
        ...entryMeta,
    }, transaction);

    if (paid > 0) {
        await recordEntry({
            customerId,
            type: 'PAYMENT',
            credit: paid,
            referenceId: orderId,
            referenceNo: invoiceNo,
            description: `Payment for ${invoiceNo} (${paymentType || 'CASH'})`,
            date: ledgerDate,
            ...entryMeta,
        }, transaction);
    }

    return { recorded: true };
}

/**
 * Copy ref_id / route_id from sales_orders onto ledger rows (fixes imports & backfill).
 */
async function syncLedgerRefFromSalesOrders() {
    const [result] = await sequelize.query(`
        UPDATE financial_ledger fl
        INNER JOIN sales_orders so ON fl.reference_id = so.id
        SET
            fl.ref_id = COALESCE(so.ref_id, fl.ref_id),
            fl.route_id = COALESCE(so.route_id, fl.route_id)
        WHERE so.ref_id IS NOT NULL
           OR so.route_id IS NOT NULL
    `);
    return { updated: result?.affectedRows ?? result ?? 0 };
}

async function attachBillDetails(entries) {
    const plainEntries = (entries || []).map((e) => (e.toJSON ? e.toJSON() : { ...e }));
    const orderIds = [...new Set(
        plainEntries
            .filter((e) => e.referenceId && (e.type === 'INVOICE' || e.type === 'PAYMENT'))
            .map((e) => e.referenceId),
    )];
    if (!orderIds.length) return plainEntries;

    const orders = await SalesOrder.findAll({
        where: { id: orderIds },
        attributes: ['id', 'invoiceNo', 'paymentType', 'paidAmount', 'creditAmount', 'status', 'createdAt'],
        include: [{
            model: SalesOrderLine,
            as: 'lines',
            include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name'] }],
        }],
    });

    const orderMap = new Map(orders.map((o) => [o.id, o.get({ plain: true })]));

    return plainEntries.map((entry) => {
        if (!entry.referenceId || !orderMap.has(entry.referenceId)) return entry;
        const order = orderMap.get(entry.referenceId);
        const lines = (order.lines || []).map((l) => {
            const qty = Number(l.quantity) || 0;
            const unitPrice = Number(l.unitPrice) || 0;
            return {
                productId: l.productId,
                productCode: l.product?.code || null,
                productName: l.product?.name || 'Product',
                quantity: qty,
                unitPrice,
                lineTotal: qty * unitPrice,
            };
        });
        const orderTotal = lines.reduce((s, l) => s + l.lineTotal, 0);
        return {
            ...entry,
            billDetails: {
                orderId: order.id,
                invoiceNo: order.invoiceNo || entry.referenceNo,
                paymentType: order.paymentType || null,
                paidAmount: Number(order.paidAmount) || 0,
                creditAmount: Number(order.creditAmount) || 0,
                orderTotal,
                lines,
            },
        };
    });
}

async function getLedgerSummary(params = {}) {
    const {
        refId,
        routeId,
        customerId,
        dateFrom,
        dateTo,
        includeBillDetails = true,
        sortOrder = 'asc',
    } = params;
    const where = {};

    if (refId) {
        where[Op.or] = [
            { refId },
            {
                referenceId: {
                    [Op.in]: sequelize.literal(
                        `(SELECT id FROM sales_orders WHERE ref_id = ${Number(refId)})`
                    ),
                },
            },
        ];
    }
    if (routeId) {
        const routeClause = {
            [Op.or]: [
                { routeId },
                {
                    referenceId: {
                        [Op.in]: sequelize.literal(
                            `(SELECT id FROM sales_orders WHERE route_id = ${Number(routeId)})`
                        ),
                    },
                },
            ],
        };
        if (where[Op.or]) {
            where[Op.and] = [{ [Op.or]: where[Op.or] }, routeClause];
            delete where[Op.or];
        } else {
            Object.assign(where, routeClause);
        }
    }
    if (customerId) where.customerId = customerId;
    if (dateFrom || dateTo) {
        where.date = {};
        if (dateFrom) where.date[Op.gte] = dateFrom;
        if (dateTo) where.date[Op.lte] = dateTo;
    }

    const rows = await FinancialLedger.findAll({
        where,
        include: [
            { model: Customer, as: 'customer', attributes: ['name'] },
            { model: Route, as: 'route', attributes: ['name'] },
            { model: Ref, as: 'ref', attributes: ['name'] }
        ],
        order: sortOrder === 'desc'
            ? [['date', 'DESC'], ['type', 'DESC'], ['id', 'DESC']]
            : [['date', 'ASC'], ['type', 'ASC'], ['id', 'ASC']],
    });

    if (includeBillDetails === false || includeBillDetails === 'false') {
        return rows.map((r) => (r.toJSON ? r.toJSON() : { ...r }));
    }
    return attachBillDetails(rows);
}

/** Statement sort for exports (asc = oldest first, desc = newest first). */
function sortLedgerForStatement(entries, sortOrder = 'asc') {
    const sign = sortOrder === 'desc' ? -1 : 1;
    return [...(entries || [])].map((e) => (e && typeof e.get === 'function' ? e.get({ plain: true }) : { ...e }))
        .sort((a, b) => {
            const da = new Date(a.date).getTime();
            const db = new Date(b.date).getTime();
            if (da !== db) return (da - db) * sign;
            const typeOrder = { INVOICE: 0, PAYMENT: 1, ADJUSTMENT: 2, CREDIT: 3 };
            const ta = typeOrder[a.type] ?? 9;
            const tb = typeOrder[b.type] ?? 9;
            if (ta !== tb) return (ta - tb) * sign;
            return ((a.id || 0) - (b.id || 0)) * sign;
        });
}

/** Closing balance: single customer = last row; system-wide = sum of each customer's latest balance. */
function computeLedgerClosingBalance(sortedPlainEntries, { customerId } = {}) {
    if (!sortedPlainEntries?.length) return 0;
    if (customerId) {
        const forCustomer = sortedPlainEntries.filter((e) => e.customerId === customerId);
        if (!forCustomer.length) return 0;
        return Number(forCustomer[forCustomer.length - 1].balance) || 0;
    }
    const byCustomer = new Map();
    for (const e of sortedPlainEntries) {
        byCustomer.set(e.customerId, Number(e.balance) || 0);
    }
    return [...byCustomer.values()].reduce((sum, b) => sum + b, 0);
}

module.exports = {
    recordEntry,
    hasInvoiceLedgerEntry,
    recordSalesOrderLedgerEntries,
    syncLedgerRefFromSalesOrders,
    getLedgerByCustomer,
    getLedgerSummary,
    attachBillDetails,
    sortLedgerForStatement,
    computeLedgerClosingBalance,
};
