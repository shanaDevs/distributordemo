/**
 * Cement outstanding report — built from live SalesOrder data (source of truth).
 * Excel import still writes cement_daily_summary for audit, but list/stats/export
 * read CONFIRMED cement invoices so deleting an import batch does not empty the report.
 */

const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { SalesOrder, SalesOrderLine, Product, Customer, Ref, Category } = require('../models');
const CementDailySummary = require('../models/CementDailySummary');
const { fn, col, literal } = require('sequelize');
const financialLedgerService = require('./financialLedgerService');
const {
    normalizeBatchName,
    isSystemBatch,
    regenerateBatchExcelFile,
} = require('./cementBatchFileService');

const CEMENT_INVOICE_PREFIX = 'CEM-';

/** Canonical ref names for cement sheets */
const CEMENT_REP_ALIASES = [
    { keys: ['sahan'], name: 'CEMENT SAHAN' },
    { keys: ['miss'], name: 'CEMENT MISS' },
    { keys: ['dilan'], name: 'CEMENT DILAN' },
];

function normalizeRepName(sheetOrRefName) {
    if (!sheetOrRefName) return 'Unassigned';
    const lower = String(sheetOrRefName).trim().toLowerCase();
    for (const { keys, name } of CEMENT_REP_ALIASES) {
        if (keys.some((k) => lower.includes(k))) return name;
    }
    return String(sheetOrRefName).trim();
}

function parseNotesField(notes, key) {
    if (!notes) return null;
    const re = new RegExp(`${key}:\\s*([^|]+)`, 'i');
    const m = notes.match(re);
    return m ? m[1].trim() : null;
}

function appendBatchToNotes(notes, batchName) {
    if (!batchName || isSystemBatch(batchName)) return notes;
    if (parseNotesField(notes, 'Batch')) return notes;
    const extra = `Batch: ${batchName}`;
    const combined = notes ? `${notes} | ${extra}` : extra;
    return combined.substring(0, 255);
}

/**
 * Resolve which Excel import batch a sales order belongs to (reuse existing file, never create a new import name).
 */
async function resolveImportBatchForOrder(order, summaryRow) {
    const fromNotes = parseNotesField(order.notes, 'Batch');
    if (fromNotes && !isSystemBatch(fromNotes)) {
        return normalizeBatchName(fromNotes);
    }

    const lookup = { customerName: summaryRow.customerName };
    if (summaryRow.billNo) lookup.billNo = summaryRow.billNo;

    const matched = await CementDailySummary.findOne({
        where: {
            ...lookup,
            importBatch: { [Op.notLike]: '(System%' },
        },
        order: [['updatedAt', 'DESC']],
    });
    if (matched?.importBatch) return normalizeBatchName(matched.importBatch);

    if (summaryRow.billNo) {
        const byBill = await CementDailySummary.findOne({
            where: {
                billNo: summaryRow.billNo,
                importBatch: { [Op.notLike]: '(System%' },
            },
            order: [['updatedAt', 'DESC']],
        });
        if (byBill?.importBatch) return normalizeBatchName(byBill.importBatch);
    }

    const latest = await CementDailySummary.findOne({
        where: { importBatch: { [Op.notLike]: '(System%' } },
        order: [['updatedAt', 'DESC']],
        attributes: ['importBatch'],
    });
    if (latest?.importBatch) return normalizeBatchName(latest.importBatch);

    return null;
}


function formatReportDate(order) {
    const fromNotes = parseNotesField(order.notes, 'Date');
    if (fromNotes) return fromNotes;
    if (order.createdAt) {
        const d = new Date(order.createdAt);
        const dd = String(d.getUTCDate()).padStart(2, '0');
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
        const yyyy = d.getUTCFullYear();
        return `${dd}/${mm}/${yyyy}`;
    }
    return null;
}

function resolvePaymentDisplay(order, totalAmount) {
    const paymentType = order.paymentType;
    const chequeStatus = order.chequeStatus;
    let receivedAmount = Number(order.paidAmount) || 0;
    let balance =
        order.creditAmount != null
            ? Number(order.creditAmount)
            : Math.max(totalAmount - receivedAmount, 0);
    if (isNaN(balance)) balance = 0;

    let paymentStatus = 'Paid';

    if (paymentType === 'CHEQUE') {
        if (chequeStatus === 'PENDING') {
            paymentStatus = 'Pending (Cheque)';
            receivedAmount = 0;
            balance = totalAmount;
        } else if (chequeStatus === 'RETURNED') {
            paymentStatus = 'Returned (Cheque)';
            receivedAmount = 0;
            balance = totalAmount;
        } else {
            paymentStatus = 'Cashed (Cheque)';
        }
    } else if (paymentType === 'CREDIT') {
        paymentStatus = balance > 0.01 ? 'Credit' : 'Paid';
    } else if (balance > 0.01) {
        paymentStatus = 'Outstanding';
    }

    return { receivedAmount, balance, paymentStatus };
}

function orderToSummaryRow(order) {
    const lines = order.lines || [];
    const totalQty = lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0);
    const totalAmount = lines.reduce(
        (s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0),
        0
    );
    const { receivedAmount, balance, paymentStatus } = resolvePaymentDisplay(order, totalAmount);

    const bagPrice = totalQty > 0 ? totalAmount / totalQty : (lines[0] ? Number(lines[0].unitPrice) : 0);
    const salesRep = order.ref?.name
        ? normalizeRepName(order.ref.name)
        : normalizeRepName(parseNotesField(order.notes, 'Rep'));

    const billNo = order.invoiceNo?.startsWith(CEMENT_INVOICE_PREFIX)
        ? order.invoiceNo.slice(CEMENT_INVOICE_PREFIX.length)
        : order.invoiceNo;

    return {
        id: order.id,
        reportDate: formatReportDate(order),
        customerName: order.customer?.name || '—',
        billNo,
        totalQty,
        bagPrice,
        totalAmount,
        receivedAmount,
        balance,
        salesRep,
        importBatch: parseNotesField(order.notes, 'Batch'),
        dueDaysLabel: null,
        paymentStatus,
        paymentType: order.paymentType || null,
        chequeStatus: order.chequeStatus || null,
        invoiceNo: order.invoiceNo,
        customerId: order.customerId,
        refId: order.refId,
        createdAt: order.createdAt,
    };
}

let _cementProductIds = null;

/** All product IDs that count as cement (name, code, or Cement category). */
async function getCementProductIds() {
    if (_cementProductIds) return _cementProductIds;

    const ids = new Set();
    const byName = await Product.findAll({
        where: { name: { [Op.like]: '%Cement%' } },
        attributes: ['id'],
    });
    const byCode = await Product.findAll({
        where: { code: { [Op.like]: 'CEM%' } },
        attributes: ['id'],
    });
    const cementCategory = await Category.findOne({
        where: { name: 'Cement' },
        attributes: ['id'],
    });
    let byCategory = [];
    if (cementCategory) {
        byCategory = await Product.findAll({
            where: { categoryId: cementCategory.id },
            attributes: ['id'],
        });
    }

    for (const p of [...byName, ...byCode, ...byCategory]) {
        if (p?.id) ids.add(p.id);
    }

    _cementProductIds = Array.from(ids);
    return _cementProductIds;
}

function resetCementProductCache() {
    _cementProductIds = null;
}

/**
 * Find or create a Ref for a cement sheet / rep name.
 */
async function findOrCreateCementRef(salesRepSheet) {
    if (!salesRepSheet) return null;
    const displayName = normalizeRepName(salesRepSheet);

    let ref = await Ref.findOne({
        where: sequelize.where(
            sequelize.fn('LOWER', sequelize.col('name')),
            displayName.toLowerCase()
        ),
    });

    if (!ref) {
        ref = await Ref.create({
            name: displayName,
            notes: 'Cement sales rep (auto-created from cement summary import)',
        });
    }

    return ref.id;
}

/**
 * Ensure standard cement refs exist (SAHAN, MISS, DILAN).
 */
async function ensureCementRefs() {
    const created = [];
    for (const { name } of CEMENT_REP_ALIASES) {
        const existing = await Ref.findOne({
            where: sequelize.where(
                sequelize.fn('LOWER', sequelize.col('name')),
                name.toLowerCase()
            ),
        });
        if (!existing) {
            await Ref.create({
                name,
                notes: 'Cement sales rep (standard)',
            });
            created.push(name);
        }
    }

    // Link existing imported invoices that have no ref_id yet
    const orphanOrders = await SalesOrder.findAll({
        where: { invoiceNo: { [Op.like]: `${CEMENT_INVOICE_PREFIX}%` }, refId: null },
        attributes: ['id', 'notes'],
    });
    for (const order of orphanOrders) {
        const repNote = parseNotesField(order.notes, 'Rep');
        if (repNote) {
            const refId = await findOrCreateCementRef(repNote);
            await SalesOrder.update({ refId }, { where: { id: order.id } });
        }
    }

    // Assign customer.ref_id from their cement sales orders when missing
    await sequelize.query(`
        UPDATE customers c
        INNER JOIN sales_orders so ON so.customer_id = c.id
        SET c.ref_id = so.ref_id
        WHERE c.ref_id IS NULL AND so.ref_id IS NOT NULL
          AND (so.invoice_no LIKE 'CEM-%' OR so.notes LIKE '%Batch:%')
    `);

    return created;
}

function applyCementRowFilters(rows, filters = {}) {
    const {
        salesRep,
        customerName,
        customerExact,
        billSearch,
        importBatch,
        balanceOnly,
        minBalance,
        maxBalance,
    } = filters;

    let result = rows;

    if (salesRep) {
        const repNorm = normalizeRepName(salesRep);
        result = result.filter(
            (r) => normalizeRepName(r.salesRep) === repNorm || r.salesRep === salesRep
        );
    }
    if (customerExact && customerExact.trim()) {
        result = result.filter((r) => r.customerName === customerExact.trim());
    } else if (customerName && customerName.trim()) {
        const term = customerName.trim().toLowerCase();
        result = result.filter((r) => r.customerName.toLowerCase().includes(term));
    }
    if (billSearch && billSearch.trim()) {
        const q = billSearch.trim().toLowerCase();
        result = result.filter(
            (r) =>
                String(r.billNo || '').toLowerCase().includes(q) ||
                String(r.invoiceNo || '').toLowerCase().includes(q)
        );
    }
    if (importBatch) {
        result = result.filter((r) => r.importBatch === importBatch);
    }
    if (balanceOnly) {
        result = result.filter((r) => Number(r.balance) > 0.01);
    }
    if (minBalance != null && minBalance !== '' && !isNaN(Number(minBalance))) {
        result = result.filter((r) => Number(r.balance) >= Number(minBalance));
    }
    if (maxBalance != null && maxBalance !== '' && !isNaN(Number(maxBalance))) {
        result = result.filter((r) => Number(r.balance) <= Number(maxBalance));
    }

    return result;
}

async function buildCementOrderWhere(filters = {}) {
    const {
        salesRep,
        customerName,
        customerExact,
        billSearch,
        importBatch,
        balanceOnly,
        minBalance,
        maxBalance,
        orderIds,
        dateFrom,
        dateTo,
    } = filters;
    const cementProductIds = await getCementProductIds();

    const orConditions = [{ invoiceNo: { [Op.like]: `${CEMENT_INVOICE_PREFIX}%` } }];
    if (cementProductIds.length > 0) {
        const idList = cementProductIds.map((id) => Number(id)).join(',');
        orConditions.push({
            id: {
                [Op.in]: literal(`(
                    SELECT DISTINCT sol.sales_order_id
                    FROM sales_order_lines sol
                    WHERE sol.product_id IN (${idList})
                )`),
            },
        });
    }

    const where = {
        status: 'CONFIRMED',
        [Op.or]: orConditions,
    };

    if ((dateFrom && String(dateFrom).trim()) || (dateTo && String(dateTo).trim())) {
        where.createdAt = {};
        const fromStr = dateFrom ? String(dateFrom).trim().slice(0, 10) : null;
        const toStr = dateTo ? String(dateTo).trim().slice(0, 10) : null;
        if (fromStr) {
            where.createdAt[Op.gte] = new Date(`${fromStr}T00:00:00.000`);
        }
        if (toStr) {
            const end = new Date(`${toStr}T23:59:59.999`);
            where.createdAt[Op.lte] = end;
        }
    }

    const include = [
        { model: Customer, as: 'customer', attributes: ['id', 'name'], required: false },
        { model: Ref, as: 'ref', attributes: ['id', 'name'], required: false },
        {
            model: SalesOrderLine,
            as: 'lines',
            include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'code'] }],
        },
    ];

    if (orderIds && orderIds.length > 0) {
        const idList = orderIds.map((id) => Number(id)).filter((n) => !isNaN(n) && n > 0);
        if (idList.length === 0) return [];
        where.id = { [Op.in]: idList };
    }

    const orders = await SalesOrder.findAll({
        where,
        include,
        order: [
            [{ model: Ref, as: 'ref' }, 'name', 'ASC'],
            [{ model: Customer, as: 'customer' }, 'name', 'ASC'],
            ['id', 'ASC'],
        ],
    });

    let rows = orders.map(orderToSummaryRow);

    if (orderIds && orderIds.length > 0) {
        const orderMap = new Map(rows.map((r) => [r.id, r]));
        rows = orderIds.map((id) => orderMap.get(Number(id))).filter(Boolean);
    } else {
        rows = applyCementRowFilters(rows, {
            salesRep,
            customerName,
            customerExact,
            billSearch,
            importBatch,
            balanceOnly,
            minBalance,
            maxBalance,
        });
    }

    return rows;
}

/**
 * Upsert cement_daily_summary snapshot from a confirmed cement sales order.
 */
async function syncCementDailySummaryFromOrder(orderId) {
    const order = await SalesOrder.findByPk(orderId, {
        include: [
            { model: Customer, as: 'customer', attributes: ['id', 'name'], required: false },
            { model: Ref, as: 'ref', attributes: ['id', 'name'], required: false },
            {
                model: SalesOrderLine,
                as: 'lines',
                include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'code'] }],
            },
        ],
    });
    if (!order || order.status !== 'CONFIRMED') return null;

    const cementProductIds = await getCementProductIds();
    const isCement =
        (order.invoiceNo && order.invoiceNo.startsWith(CEMENT_INVOICE_PREFIX)) ||
        (order.lines || []).some((l) => cementProductIds.includes(l.productId));
    if (!isCement) return null;

    const row = orderToSummaryRow(order);
    const importBatch = await resolveImportBatchForOrder(order, row);
    if (!importBatch) return null;

    const notesWithBatch = appendBatchToNotes(order.notes, importBatch);
    if (notesWithBatch !== order.notes) {
        await order.update({ notes: notesWithBatch });
    }

    const lookup = { customerName: row.customerName, importBatch };
    if (row.billNo) lookup.billNo = row.billNo;

    let existing = await CementDailySummary.findOne({
        where: lookup,
        order: [['id', 'DESC']],
    });

    if (!existing && row.billNo) {
        existing = await CementDailySummary.findOne({
            where: { customerName: row.customerName, billNo: row.billNo, importBatch },
            order: [['id', 'DESC']],
        });
    }

    const payload = {
        reportDate: row.reportDate,
        customerName: row.customerName,
        billNo: row.billNo,
        totalQty: row.totalQty,
        bagPrice: row.bagPrice,
        totalAmount: row.totalAmount,
        receivedAmount: row.receivedAmount,
        balance: row.balance,
        salesRep: row.salesRep,
        importBatch,
        dueDaysLabel: row.paymentStatus || null,
    };

    let result;
    if (existing) {
        await existing.update(payload);
        result = { updated: true, id: existing.id, importBatch };
    } else {
        const created = await CementDailySummary.create(payload);
        result = { created: true, id: created.id, importBatch };
    }

    await regenerateBatchExcelFile(importBatch).catch((err) =>
        console.error('Regenerate batch Excel after order sync:', err)
    );

    return result;
}

async function listFromSalesOrders(params = {}) {
    const { page = 1, limit = 500 } = params;
    const rows = await buildCementOrderWhere(params);
    const offset = (Number(page) - 1) * Number(limit);
    const items = rows.slice(offset, offset + Number(limit));
    return { items, total: rows.length, page: Number(page) };
}

async function getStatsFromSalesOrders(filters = {}) {
    const rows = await buildCementOrderWhere(filters);

    const byRepMap = new Map();
    const customerBalanceMap = new Map();

    for (const r of rows) {
        const rep = r.salesRep || 'Unassigned';
        if (!byRepMap.has(rep)) {
            byRepMap.set(rep, {
                salesRep: rep,
                billCount: 0,
                customerCount: new Set(),
                totalAmount: 0,
                totalReceived: 0,
                totalBalance: 0,
            });
        }
        const agg = byRepMap.get(rep);
        agg.billCount++;
        agg.customerCount.add(r.customerName);
        agg.totalAmount += Number(r.totalAmount) || 0;
        agg.totalReceived += Number(r.receivedAmount) || 0;
        agg.totalBalance += Number(r.balance) || 0;

        if (Number(r.balance) > 0) {
            const ck = `${r.customerName}::${rep}`;
            customerBalanceMap.set(ck, {
                customerName: r.customerName,
                salesRep: rep,
                totalBalance: (customerBalanceMap.get(ck)?.totalBalance || 0) + Number(r.balance),
            });
        }
    }

    const byRep = Array.from(byRepMap.values()).map((a) => ({
        salesRep: a.salesRep,
        billCount: a.billCount,
        customerCount: a.customerCount.size,
        totalAmount: a.totalAmount,
        totalReceived: a.totalReceived,
        totalBalance: a.totalBalance,
    }));

    const topCustomers = Array.from(customerBalanceMap.values())
        .sort((a, b) => b.totalBalance - a.totalBalance)
        .slice(0, 5);

    const batchSet = new Set();
    for (const r of rows) {
        if (r.importBatch && !isSystemBatch(r.importBatch)) batchSet.add(r.importBatch);
    }
    const summaryBatches = await CementDailySummary.findAll({
        attributes: [[fn('DISTINCT', col('import_batch')), 'importBatch']],
        raw: true,
    });
    for (const b of summaryBatches) {
        if (b.importBatch && !isSystemBatch(b.importBatch)) batchSet.add(b.importBatch);
    }

    return { byRep, topCustomers, batches: Array.from(batchSet) };
}

/**
 * Create financial ledger entries for confirmed cement invoices that have none yet
 * (e.g. imports before ledger integration, or orders confirmed outside confirmOrder).
 */
async function backfillLedgerForCementOrders() {
    const cementProductIds = await getCementProductIds();
    const orConditions = [{ invoiceNo: { [Op.like]: `${CEMENT_INVOICE_PREFIX}%` } }];
    if (cementProductIds.length > 0) {
        const idList = cementProductIds.map((id) => Number(id)).join(',');
        orConditions.push({
            id: {
                [Op.in]: literal(`(
                    SELECT DISTINCT sol.sales_order_id
                    FROM sales_order_lines sol
                    WHERE sol.product_id IN (${idList})
                )`),
            },
        });
    }

    const orders = await SalesOrder.findAll({
        where: {
            status: 'CONFIRMED',
            [Op.or]: orConditions,
            id: {
                [Op.notIn]: literal(`(
                    SELECT DISTINCT reference_id
                    FROM financial_ledger
                    WHERE type = 'INVOICE' AND reference_id IS NOT NULL
                )`),
            },
        },
        include: [{ model: SalesOrderLine, as: 'lines' }],
    });

    let backfilled = 0;
    for (const order of orders) {
        const orderTotal = (order.lines || []).reduce(
            (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
            0
        );
        const paidAmount = Number(order.paidAmount) || 0;
        const { recorded } = await financialLedgerService.recordSalesOrderLedgerEntries({
            customerId: order.customerId,
            orderId: order.id,
            invoiceNo: order.invoiceNo,
            orderTotal,
            paidAmount,
            paymentType: order.paymentType || 'CASH',
            date: order.createdAt,
            refId: order.refId,
            routeId: order.routeId,
        });
        if (recorded) backfilled++;
    }

    await financialLedgerService.syncLedgerRefFromSalesOrders();

    return { backfilled, checked: orders.length };
}

async function getBatchesFromSystem() {
    const rows = await buildCementOrderWhere({});
    const counts = new Map();
    for (const r of rows) {
        if (!r.importBatch || isSystemBatch(r.importBatch)) continue;
        counts.set(r.importBatch, (counts.get(r.importBatch) || 0) + 1);
    }

    const summaryRows = await CementDailySummary.findAll({
        attributes: ['importBatch', [fn('COUNT', col('id')), 'count']],
        where: { importBatch: { [Op.notLike]: '(System%' } },
        group: ['importBatch'],
        raw: true,
    });
    for (const s of summaryRows) {
        if (s.importBatch && !isSystemBatch(s.importBatch) && !counts.has(s.importBatch)) {
            counts.set(s.importBatch, Number(s.count) || 0);
        }
    }

    return Array.from(counts.entries())
        .map(([importBatch, count]) => ({ importBatch, count }))
        .sort((a, b) => String(b.importBatch).localeCompare(String(a.importBatch)));
}

module.exports = {
    listFromSalesOrders,
    getStatsFromSalesOrders,
    getBatchesFromSystem,
    findOrCreateCementRef,
    ensureCementRefs,
    buildCementOrderWhere,
    applyCementRowFilters,
    syncCementDailySummaryFromOrder,
    backfillLedgerForCementOrders,
    getCementProductIds,
    resetCementProductCache,
    normalizeRepName,
    orderToSummaryRow,
    resolveImportBatchForOrder,
    appendBatchToNotes,
    normalizeBatchName: require('./cementBatchFileService').normalizeBatchName,
};
