/**
 * cementImportService.js
 *
 * Converts parsed cement-summary records (from cementSummaryController.parseSheet)
 * into real SalesOrder + SalesOrderLine rows so the data appears everywhere in the
 * system: customer outstanding, ledger, reports, dashboards, settle-bill dialog, etc.
 *
 * Design decisions (see plan):
 *   - invoiceNo  = "CEM-{billNo}" or "CEM-{batchSlug}-{idx}" when billNo is absent
 *   - status     = CONFIRMED immediately (historical bills)
 *   - paymentType= CREDIT when balance > 0, CASH when fully paid
 *   - creditAmount = balance (still outstanding)
 *   - paidAmount   = receivedAmount
 *   - No stock ledger entries (historical import, stock already consumed)
 *   - Duplicate detection: skip if invoice_no already exists in sales_orders
 */

const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { Customer, Product, Warehouse, SalesOrder, SalesOrderLine, Category, RefPayment } = require('../models');
const {
    findOrCreateCementRef,
    ensureCementRefs,
    backfillLedgerForCementOrders,
    resetCementProductCache,
    syncCementDailySummaryFromOrder,
} = require('./cementSummaryService');
const { normalizeBatchName, regenerateBatchExcelFile } = require('./cementBatchFileService');
const CementDailySummary = require('../models/CementDailySummary');
const financialLedgerService = require('./financialLedgerService');
const COMPANY = require('../config/company');

// ── In-process caches (reset per importCementOrders call) ────────────────────
let _product = null;
let _warehouse = null;
const _customerCache = new Map();   // name (lower) → Customer id
const _refCache = new Map();        // sheetName (lower) → Ref id

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Parse "DD/MM/YYYY" or Excel serial-as-string into a JS Date.
 * Returns null if unparseable.
 */
function parseReportDate(str) {
    if (!str) return null;
    // DD/MM/YYYY
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str.trim());
    if (m) {
        const [, dd, mm, yyyy] = m;
        const d = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
        return isNaN(d.getTime()) ? null : d;
    }
    // fallback — let JS try
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
}

/**
 * Find or create the single "Lanwa Cement Bag" product.
 * Cached for the lifetime of one importCementOrders call.
 */
async function findOrCreateCementProduct() {
    if (_product) return _product;

    // Try to find an existing cement product
    let product = await Product.findOne({
        where: { name: { [Op.like]: '%Cement%' } },
        order: [['id', 'ASC']],
    });

    if (!product) {
        // Find or create a "Cement" category
        let [category] = await Category.findOrCreate({
            where: { name: 'Cement' },
            defaults: { name: 'Cement', code: 'CEM', parentId: null },
        });

        product = await Product.create({
            code: 'CEM-BAG',
            name: COMPANY.productName,
            description: 'Imported via cement daily summary Excel',
            categoryId: category.id,
            mrp: 0,
            costing: 0,
            selling: 0,
        });
    }

    _product = product;
    return product;
}

/**
 * Return the first warehouse in the DB (cached).
 */
async function getDefaultWarehouse() {
    if (_warehouse) return _warehouse;
    _warehouse = await Warehouse.findOne({ order: [['id', 'ASC']] });
    return _warehouse;
}

/**
 * Find or create a Customer by exact name (case-insensitive).
 * Returns { id, wasCreated }.
 */
async function resolveCustomer(name, refId = null) {
    const key = name.trim().toLowerCase();
    if (_customerCache.has(key)) {
        const cachedId = _customerCache.get(key);
        if (refId) {
            const existing = await Customer.findByPk(cachedId);
            if (existing && !existing.refId) {
                await existing.update({ refId });
            }
        }
        return { id: cachedId, wasCreated: false };
    }

    let customer = await Customer.findOne({
        where: sequelize.where(
            sequelize.fn('LOWER', sequelize.col('name')),
            key
        ),
    });

    let wasCreated = false;
    if (!customer) {
        customer = await Customer.create({ name: name.trim(), refId: refId || null });
        wasCreated = true;
    } else if (refId && !customer.refId) {
        await customer.update({ refId });
    }

    _customerCache.set(key, customer.id);
    return { id: customer.id, wasCreated };
}

async function resolveRef(salesRepSheet) {
    if (!salesRepSheet) return null;
    const key = salesRepSheet.trim().toLowerCase();
    if (_refCache.has(key)) return _refCache.get(key);
    const refId = await findOrCreateCementRef(salesRepSheet);
    _refCache.set(key, refId);
    return refId;
}

/**
 * Build a safe invoice number from a bill number string.
 * Strips any characters that could cause unique-constraint issues.
 */
function buildInvoiceNo(billNo, batchSlug, idx) {
    if (billNo && String(billNo).trim()) {
        return `CEM-${String(billNo).trim()}`;
    }
    return `CEM-${batchSlug}-${idx}`;
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Convert parsed cement-summary records into real SalesOrders.
 *
 * @param {Array}  records   — output of parseSheet() in cementSummaryController
 * @param {string} batchName — human-readable batch identifier (e.g. the filename)
 * @returns {Promise<{ created: number, skipped: number, customersCreated: number, errors: string[] }>}
 */
async function importCementOrders(records, batchName) {
    const normalizedBatch = normalizeBatchName(batchName);
    // Reset per-call caches
    _product = null;
    _warehouse = null;
    _customerCache.clear();
    _refCache.clear();

    const result = { created: 0, updated: 0, skipped: 0, customersCreated: 0, errors: [] };
    if (!records || records.length === 0) return result;

    // Pre-flight: ensure product, warehouse, and cement refs exist
    await ensureCementRefs();
    const product = await findOrCreateCementProduct();
    const { resetCementProductCache } = require('./cementSummaryService');
    resetCementProductCache();
    const warehouse = await getDefaultWarehouse();

    if (!warehouse) {
        result.errors.push('No warehouse found in the system. Please create at least one warehouse first.');
        return result;
    }

    // Slug for generated invoice numbers when billNo is absent
    const batchSlug = normalizedBatch
        .replace(/[^a-zA-Z0-9-_]/g, '-')
        .substring(0, 20);

    // Collect all candidate invoice numbers to batch-check for duplicates
    const candidateInvoiceNos = records.map((r, i) => buildInvoiceNo(r.billNo, batchSlug, i));
    const existingSet = new Set();
    if (candidateInvoiceNos.length > 0) {
        const existing = await SalesOrder.findAll({
            where: { invoiceNo: { [Op.in]: candidateInvoiceNos } },
            attributes: ['invoiceNo'],
            raw: true,
        });
        for (const row of existing) existingSet.add(row.invoiceNo);
    }

    for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        const invoiceNo = candidateInvoiceNos[i];

        try {
            // Duplicate: update existing invoice + Excel snapshot row (same batch/file)
            if (existingSet.has(invoiceNo)) {
                try {
                    const existingOrder = await SalesOrder.findOne({
                        where: { invoiceNo },
                        include: [{ model: SalesOrderLine, as: 'lines' }],
                    });
                    if (existingOrder) {
                        const totalAmount = parseFloat(rec.totalAmount) || 0;
                        const receivedAmount = parseFloat(rec.receivedAmount) || 0;
                        const balance =
                            parseFloat(rec.balance) ?? Math.max(totalAmount - receivedAmount, 0);
                        const totalQty = parseFloat(rec.totalQty) || 1;
                        let unitPrice = parseFloat(rec.bagPrice) || 0;
                        if (unitPrice === 0 && totalQty > 0) unitPrice = totalAmount / totalQty;

                        const paymentType = balance > 0 ? 'CREDIT' : 'CASH';
                        const notes = [
                            rec.reportDate ? `Date: ${rec.reportDate}` : null,
                            rec.salesRep ? `Rep: ${rec.salesRep}` : null,
                            `Batch: ${normalizedBatch}`,
                        ]
                            .filter(Boolean)
                            .join(' | ')
                            .substring(0, 255);

                        await existingOrder.update({
                            paymentType,
                            creditAmount: balance > 0 ? balance : null,
                            paidAmount: receivedAmount > 0 ? receivedAmount : null,
                            notes,
                            refId: (await resolveRef(rec.salesRep)) || existingOrder.refId,
                        });

                        const line = existingOrder.lines?.[0];
                        if (line) {
                            await line.update({ quantity: totalQty, unitPrice });
                        }

                        await CementDailySummary.destroy({
                            where: {
                                customerName: rec.customerName.trim(),
                                billNo: rec.billNo || null,
                                importBatch: normalizedBatch,
                            },
                        });
                        await CementDailySummary.create({
                            reportDate: rec.reportDate,
                            customerName: rec.customerName.trim(),
                            billNo: rec.billNo || null,
                            totalQty,
                            bagPrice: unitPrice,
                            totalAmount,
                            receivedAmount,
                            balance,
                            salesRep: rec.salesRep,
                            importBatch: normalizedBatch,
                            dueDaysLabel: null,
                        });

                        await syncCementDailySummaryFromOrder(existingOrder.id);
                        result.updated++;
                    } else {
                        result.skipped++;
                    }
                } catch (dupErr) {
                    result.errors.push(`[${invoiceNo}] update: ${dupErr.message}`);
                }
                continue;
            }

            // Resolve ref first (sheet name → CEMENT SAHAN / MISS / DILAN)
            const refId = await resolveRef(rec.salesRep);

            const { id: customerId, wasCreated } = await resolveCustomer(rec.customerName, refId);
            if (wasCreated) result.customersCreated++;

            // Parse date for createdAt override
            const parsedDate = parseReportDate(rec.reportDate);

            // Amounts
            const totalAmount   = parseFloat(rec.totalAmount)   || 0;
            const receivedAmount = parseFloat(rec.receivedAmount) || 0;
            const balance        = parseFloat(rec.balance)        ?? Math.max(totalAmount - receivedAmount, 0);
            const totalQty       = parseFloat(rec.totalQty)       || 1;

            // Unit price: prefer bagPrice, fall back to totalAmount / qty
            let unitPrice = parseFloat(rec.bagPrice) || 0;
            if (unitPrice === 0 && totalQty > 0) {
                unitPrice = totalAmount / totalQty;
            }

            // Payment classification
            const paymentType = balance > 0 ? 'CREDIT' : 'CASH';
            const creditAmount = balance > 0 ? balance : null;
            const paidAmount   = receivedAmount > 0 ? receivedAmount : null;

            // Notes: store original date string + sales rep for traceability
            const notes = [
                rec.reportDate ? `Date: ${rec.reportDate}` : null,
                rec.salesRep   ? `Rep: ${rec.salesRep}` : null,
                `Batch: ${normalizedBatch}`,
            ].filter(Boolean).join(' | ').substring(0, 255);

            const t = await sequelize.transaction();
            try {
                const order = await SalesOrder.create({
                    invoiceNo,
                    warehouseId: warehouse.id,
                    customerId,
                    routeId: null,
                    refId,
                    status: 'CONFIRMED',
                    paymentType,
                    creditAmount,
                    paidAmount,
                    notes,
                    // Override createdAt to the bill date if parseable
                    ...(parsedDate ? { createdAt: parsedDate } : {}),
                }, { transaction: t });

                await SalesOrderLine.create({
                    salesOrderId: order.id,
                    productId: product.id,
                    quantity: totalQty,
                    unitPrice,
                    stockLedgerId: null,   // no stock ledger for historical import
                }, { transaction: t });

                await financialLedgerService.recordSalesOrderLedgerEntries({
                    customerId,
                    orderId: order.id,
                    invoiceNo,
                    orderTotal: totalAmount,
                    paidAmount: receivedAmount,
                    paymentType,
                    date: parsedDate || order.createdAt,
                    refId,
                    routeId: null,
                }, t);

                if (receivedAmount > 0) {
                    await RefPayment.create({
                        salesOrderId: order.id,
                        amount: receivedAmount,
                        paymentType: paymentType || 'CASH',
                        notes: 'Payment from cement Excel import',
                        status: 'CASHED',
                    }, { transaction: t });
                }

                await t.commit();

                await syncCementDailySummaryFromOrder(order.id);

                // Register in duplicate-guard for subsequent rows in same batch
                existingSet.add(invoiceNo);
                result.created++;
            } catch (innerErr) {
                await t.rollback();
                throw innerErr;
            }
        } catch (e) {
            result.errors.push(`[${invoiceNo}] ${rec.customerName}: ${e.message}`);
        }
    }

    // Backfill ledger for any older CEM imports that pre-date ledger integration
    try {
        const backfill = await backfillLedgerForCementOrders();
        result.ledgerBackfilled = backfill.backfilled;
    } catch (backfillErr) {
        result.errors.push(`Ledger backfill: ${backfillErr.message}`);
    }

    await regenerateBatchExcelFile(normalizedBatch).catch((err) =>
        console.error('Regenerate batch Excel after import:', err)
    );

    return result;
}

module.exports = { importCementOrders };
