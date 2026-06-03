const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { SalesOrder, SalesOrderLine, StockLedger, Warehouse, Customer, Route, Product, RefPayment } = require('../models');
const stockLedgerService = require('./stockLedgerService');
const financialLedgerService = require('./financialLedgerService');
const payrollService = require('./PayrollService');


const INVOICE_SEQUENCE_NAME = 'sales_invoice';

async function ensureSequencesTable() {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS sequences (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(50) NOT NULL UNIQUE,
            current_value INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
}

async function getNextInvoiceNo(transaction) {
    // Ensure table + row exist before incrementing (DDL must run outside transaction)
    await ensureSequencesTable();
    await sequelize.query(
        `INSERT INTO sequences (name, current_value) VALUES (?, 0) ON DUPLICATE KEY UPDATE name = name`,
        { replacements: [INVOICE_SEQUENCE_NAME] }
    );
    await sequelize.query(
        `UPDATE sequences SET current_value = current_value + 1 WHERE name = ?`,
        { replacements: [INVOICE_SEQUENCE_NAME], transaction }
    );
    const [rows] = await sequelize.query(
        `SELECT current_value AS val FROM sequences WHERE name = ?`,
        { replacements: [INVOICE_SEQUENCE_NAME], transaction }
    );
    const val = Number(rows[0]?.val ?? 1);
    return `INV${String(val).padStart(4, '0')}`;
}

function toOrderResponse(order) {
    const plain = order.get ? order.get({ plain: true }) : order;
    return {
        id: plain.id,
        invoiceNo: plain.invoiceNo,
        doNumber: plain.doNumber || null,
        warehouseId: plain.warehouseId,
        customerId: plain.customerId,
        routeId: plain.routeId,
        refId: plain.refId,
        status: plain.status,
        paymentType: plain.paymentType || null,
        chequeNumber: plain.chequeNumber || null,
        chequeDate: plain.chequeDate || null,
        bank: plain.bank || null,
        chequeStatus: plain.chequeStatus || null,
        loadingCode: plain.loadingCode || null,
        warehouse: plain.warehouse,
        customer: plain.customer,
        route: plain.route,
        ref: plain.ref,
        lines: (plain.lines || []).map(l => ({
            id: l.id,
            productId: l.productId,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            product: l.product
        })),
        paidAmount: plain.paidAmount !== null && plain.paidAmount !== undefined ? Number(plain.paidAmount) : 0,
        creditAmount: plain.creditAmount !== null && plain.creditAmount !== undefined ? Number(plain.creditAmount) : null,
        payments: plain.payments || [],
        createdAt: plain.createdAt,
        updatedAt: plain.updatedAt
    };
}

function parseDateBoundary(dateValue, endOfDay = false) {
    if (!dateValue) return null;

    // Treat YYYY-MM-DD as a local calendar date to avoid timezone drift.
    const ymd = String(dateValue).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymd) {
        const year = Number(ymd[1]);
        const monthIndex = Number(ymd[2]) - 1;
        const day = Number(ymd[3]);
        return endOfDay
            ? new Date(year, monthIndex, day, 23, 59, 59, 999)
            : new Date(year, monthIndex, day, 0, 0, 0, 0);
    }

    const parsed = new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return null;
    if (endOfDay) parsed.setHours(23, 59, 59, 999);
    else parsed.setHours(0, 0, 0, 0);
    return parsed;
}

function buildCreatedAtFilter(dateFrom, dateTo) {
    if (!dateFrom && !dateTo) return null;

    const createdAt = {};
    const fromDate = parseDateBoundary(dateFrom, false);
    const toDate = parseDateBoundary(dateTo, true);

    if (fromDate) createdAt[Op.gte] = fromDate;
    if (toDate) createdAt[Op.lte] = toDate;

    return Object.keys(createdAt).length ? createdAt : null;
}

async function listSalesOrders(params = {}) {
    const { page = 1, limit = 20, status, loadingCode, invoiceNo, warehouseId, routeId, customerId, refId, paymentType, search, dateFrom, dateTo } = params;
    const limitVal = Math.min(Number(limit) || 20, 100);
    const offset = ((Number(page) || 1) - 1) * limitVal;

    const where = {};
    if (status) where.status = status;
    if (loadingCode) where.loadingCode = loadingCode;
    if (warehouseId) where.warehouseId = Number(warehouseId);
    if (routeId) where.routeId = Number(routeId);
    if (customerId) where.customerId = Number(customerId);
    if (refId) where.refId = Number(refId);
    if (paymentType) where.paymentType = paymentType;
    if (invoiceNo) {
        where.invoiceNo = { [Op.like]: `%${invoiceNo}%` };
    } else if (search) {
        where.invoiceNo = { [Op.like]: `%${search}%` };
    }
    const createdAtFilter = buildCreatedAtFilter(dateFrom, dateTo);
    if (createdAtFilter) where.createdAt = createdAtFilter;

    const { count, rows } = await SalesOrder.findAndCountAll({
        where,
        limit: limitVal,
        offset,
        order: [['id', 'DESC']],
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: Customer, as: 'customer', attributes: ['id', 'name', 'mobile'] },
            { model: Route, as: 'route', attributes: ['id', 'name'] },
            { model: require('../models').Ref, as: 'ref', attributes: ['id', 'name'] },
            { model: RefPayment, as: 'payments' },
            { model: SalesOrderLine, as: 'lines', include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name', 'mrp', 'selling'] }] }
        ]
    });
    const totalPages = Math.ceil(count / limitVal) || 1;
    return {
        items: rows.map(r => toOrderResponse(r)),
        total: count,
        page: Number(page) || 1,
        limit: Number(limit) || 20,
        totalPages
    };
}

async function getSalesOrderById(id) {
    const { Ref } = require('../models');
    const order = await SalesOrder.findByPk(id, {
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: Customer, as: 'customer', attributes: ['id', 'name', 'nic', 'mobile', 'address'] },
            { model: Route, as: 'route', attributes: ['id', 'name'] },
            { model: Ref, as: 'ref', attributes: ['id', 'name'] },
            { model: RefPayment, as: 'payments' },
            { model: SalesOrderLine, as: 'lines', include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name', 'mrp', 'selling'] }] }
        ]
    });
    if (!order) return null;
    return toOrderResponse(order);
}

/**
 * Initiate a new sales order (PENDING). Uses transaction for invoice sequence.
 */
async function initiateSalesOrder(data) {
    const t = await sequelize.transaction();
    try {
        const invoiceNo = await getNextInvoiceNo(t);
        const order = await SalesOrder.create({
            invoiceNo,
            warehouseId: data.warehouseId,
            customerId: data.customerId || null,
            routeId: data.routeId || null,
            refId: data.refId || null,
            status: 'PENDING'
        }, { transaction: t });
        await t.commit();
        return getSalesOrderById(order.id);
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

/**
 * Add a line and allocate stock. Runs in transaction: check available, create ALLOCATED entry, create line with ledger_id.
 */
async function addLine(orderId, { productId, quantity, unitPrice }) {
    const order = await SalesOrder.findByPk(orderId);
    if (!order) return null;
    if (order.status !== 'PENDING') throw new Error('Only PENDING orders can be modified');
    const qty = Number(quantity);
    if (!(qty > 0)) throw new Error('Quantity must be greater than 0');

    const t = await sequelize.transaction();
    try {
    console.log(`[addLine] Adding ${qty} of product ${productId} to order ${orderId} (Stock check bypassed)`);
        // Stock check removed by user request to allow overselling/pre-orders

        let ledgerId = null;
        
        // Only create stock ledger entry if warehouse is assigned
        if (order.warehouseId) {
            const ledgerEntry = await stockLedgerService.addEntry({
                warehouseId: order.warehouseId,
                productId,
                type: 'ALLOCATED',
                quantity: -qty,
                referenceType: 'SALES_ORDER',
                referenceId: orderId
            }, t);
            ledgerId = ledgerEntry.id;
        }

        const line = await SalesOrderLine.create({
            salesOrderId: orderId,
            productId,
            quantity: qty,
            unitPrice: Number(unitPrice) || 0,
            stockLedgerId: ledgerId
        }, { transaction: t });

        await t.commit();
        const full = await SalesOrderLine.findByPk(line.id, {
            include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name', 'mrp', 'selling'] }]
        });
        return full.get({ plain: true });
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

/**
 * Remove a line and revoke allocation: create compensating +qty ledger entry, delete line.
 */
async function removeLine(orderId, lineId) {
    const order = await SalesOrder.findByPk(orderId);
    if (!order) return null;
    if (order.status !== 'PENDING') throw new Error('Only PENDING orders can be modified');

    const line = await SalesOrderLine.findOne({ where: { id: lineId, salesOrderId: orderId } });
    if (!line) return null;

    const t = await sequelize.transaction();
    try {
        // Only release stock if warehouse is assigned
        if (order.warehouseId) {
            await stockLedgerService.addEntry({
                warehouseId: order.warehouseId,
                productId: line.productId,
                type: 'ALLOCATED',
                quantity: Number(line.quantity),
                referenceType: 'SALES_ORDER_RELEASE',
                referenceId: orderId
            }, t);
        }
        await line.destroy({ transaction: t });
        await t.commit();
        return { removed: true };
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

/**
 * Update a line: modify quantity and unitPrice, adjusting stock allocation accordingly.
 */
async function updateLine(orderId, lineId, { quantity, unitPrice }) {
    const order = await SalesOrder.findByPk(orderId);
    if (!order) return null;
    if (order.status !== 'PENDING') throw new Error('Only PENDING orders can be modified');

    const line = await SalesOrderLine.findOne({ where: { id: lineId, salesOrderId: orderId } });
    if (!line) return null;

    const newQty = Number(quantity);
    if (!(newQty > 0)) throw new Error('Quantity must be greater than 0');

    const t = await sequelize.transaction();
    try {
        const qtyDifference = newQty - Number(line.quantity);

        // If quantity changed and warehouse is assigned, adjust stock allocation
        if (qtyDifference !== 0 && order.warehouseId) {
            await stockLedgerService.addEntry({
                warehouseId: order.warehouseId,
                productId: line.productId,
                type: 'ALLOCATED',
                quantity: -qtyDifference, // Negative because ALLOCATED uses negative quantities
                referenceType: 'SALES_ORDER_UPDATE',
                referenceId: orderId
            }, t);
        }

        // Update line quantity and unitPrice
        await line.update({
            quantity: newQty,
            unitPrice: Number(unitPrice) || 0
        }, { transaction: t });

        await t.commit();

        const updated = await SalesOrderLine.findByPk(lineId, {
            include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name', 'mrp', 'selling'] }]
        });
        return updated.get({ plain: true });
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

/**
 * Confirm order: change each line's ledger entry from ALLOCATED to SOLD.
 * Supports: full payment, partial payment, or mixed payment (part now + part credit)
 */
async function confirmOrder(orderId, { paymentType, chequeNumber, chequeDate, bank, paidAmount, remainingAsCredit } = {}) {
    const order = await SalesOrder.findByPk(orderId, { include: [{ model: SalesOrderLine, as: 'lines' }] });
    if (!order) return null;
    if (order.status !== 'PENDING') throw new Error('Only PENDING orders can be confirmed');
    if (!paymentType) throw new Error('Payment type is required to confirm an order');
    if (paymentType === 'CHEQUE') {
        if (!chequeNumber) throw new Error('Cheque number is required for cheque payment');
        if (!chequeDate) throw new Error('Cheque date is required for cheque payment');
    }

    // Calculate order total
    const orderTotal = order.lines.reduce((sum, line) => sum + (Number(line.quantity) * Number(line.unitPrice || 0)), 0);
    
    // Validate partial payment amounts if provided
    if (paidAmount) {
        const paidNum = Number(paidAmount);
        if (paidNum <= 0) throw new Error('Paid amount must be greater than 0');
        if (paidNum > orderTotal) throw new Error('Paid amount cannot exceed order total');
        
        const creditNum = remainingAsCredit ? Number(remainingAsCredit) : (orderTotal - paidNum);
        if (paidNum + creditNum !== orderTotal) {
            throw new Error('Paid amount + credit amount must equal order total');
        }
    }

    const t = await sequelize.transaction();
    try {
        for (const line of order.lines) {
            if (line.stockLedgerId) {
                const ledger = await StockLedger.findByPk(line.stockLedgerId, { transaction: t });
                if (ledger) await ledger.update({ type: 'SOLD' }, { transaction: t });
            }
        }
        
        const updateData = {
            status: 'CONFIRMED',
            paymentType: paymentType || null,
            chequeNumber: paymentType === 'CHEQUE' ? (chequeNumber || null) : null,
            chequeDate: paymentType === 'CHEQUE' ? (chequeDate || null) : null,
            bank: ['CHEQUE', 'BANK'].includes(paymentType) ? (bank || null) : null,
            chequeStatus: paymentType === 'CHEQUE' ? 'PENDING' : null,
        };

        // Handle partial/mixed payments
        if (paidAmount) {
            updateData.paidAmount = Number(paidAmount);
            updateData.creditAmount = remainingAsCredit ? Number(remainingAsCredit) : (orderTotal - Number(paidAmount));
        } else {
            updateData.paidAmount = (paymentType === 'CREDIT') ? 0 : orderTotal;
            updateData.creditAmount = (paymentType === 'CREDIT') ? orderTotal : 0;
        }

        await order.update(updateData, { transaction: t });

        // Record payment transaction
        if (updateData.paidAmount > 0) {
            await RefPayment.create({
                salesOrderId: orderId,
                amount: updateData.paidAmount,
                paymentType: paymentType || 'CASH',
                chequeNumber: updateData.chequeNumber,
                chequeDate: updateData.chequeDate,
                bank: updateData.bank,
                notes: 'Initial payment during confirmation',
                status: paymentType === 'CHEQUE' ? 'PENDING' : 'CASHED'
            }, { transaction: t });
        }

        await financialLedgerService.recordSalesOrderLedgerEntries({
            customerId: order.customerId,
            orderId,
            invoiceNo: order.invoiceNo,
            orderTotal,
            paidAmount: updateData.paidAmount,
            paymentType,
            date: order.createdAt,
            refId: order.refId,
            routeId: order.routeId,
        }, t);

        await t.commit();

        const { syncCementDailySummaryFromOrder } = require('./cementSummaryService');
        syncCementDailySummaryFromOrder(orderId).catch((err) =>
            console.error('Cement summary sync after confirm:', err)
        );
        
        // Calculate payroll commission (Order Commission)
        if (order.refId) {
            payrollService.calculateOrderCommission(orderId).catch(err => console.error('Payroll error:', err));
            // Also check for collection commission if it was cashed immediately (Cash/Bank)
            if (paymentType !== 'CHEQUE' && paymentType !== 'CREDIT') {
                payrollService.calculateCollectionCommission(order.refId).catch(err => console.error('Payroll error:', err));
            }
        }

        return getSalesOrderById(orderId);
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

/**
 * Submit order: Finalize the order from the agent's side but keep status PENDING.
 */
async function submitOrder(orderId, data) {
    const order = await SalesOrder.findByPk(orderId);
    if (!order) return null;
    if (order.status !== 'PENDING') throw new Error('Order is already processed');

    // Update with intended payment details but keep status as PENDING for admin review
    await order.update({
        paymentType: data.paymentType || null,
        chequeNumber: data.chequeNumber || null,
        chequeDate: data.chequeDate || null,
        bank: data.bank || null,
        paidAmount: data.paidAmount !== undefined ? Number(data.paidAmount) : undefined,
        creditAmount: data.remainingAsCredit !== undefined ? Number(data.remainingAsCredit) : undefined,
        // Status remains PENDING
    });

    return getSalesOrderById(orderId);
}

/**
 * Revoke order: release all allocations (compensating +qty), set status REVOKED.
 */
async function revokeOrder(orderId) {
    const order = await SalesOrder.findByPk(orderId, { include: [{ model: SalesOrderLine, as: 'lines' }] });
    if (!order) return null;
    if (order.status !== 'PENDING') throw new Error('Only PENDING orders can be revoked');

    const t = await sequelize.transaction();
    try {
        // Only release stock if warehouse is assigned
        if (order.warehouseId) {
            for (const line of order.lines) {
                await stockLedgerService.addEntry({
                    warehouseId: order.warehouseId,
                    productId: line.productId,
                    type: 'ALLOCATED',
                    quantity: Number(line.quantity),
                    referenceType: 'SALES_ORDER_RELEASE',
                    referenceId: orderId
                }, t);
            }
        }
        await order.update({ status: 'REVOKED' }, { transaction: t });
        await t.commit();
        return getSalesOrderById(orderId);
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

/**
 * Delete order: release all allocations and remove order + lines from database.
 */
async function deleteOrder(orderId) {
    const order = await SalesOrder.findByPk(orderId, { include: [{ model: SalesOrderLine, as: 'lines' }] });
    if (!order) return null;
    if (order.status !== 'PENDING') throw new Error('Only PENDING orders can be deleted');

    const t = await sequelize.transaction();
    try {
        // Release all allocations (only if warehouse is assigned)
        if (order.warehouseId) {
            for (const line of order.lines) {
                await stockLedgerService.addEntry({
                    warehouseId: order.warehouseId,
                    productId: line.productId,
                    type: 'ALLOCATED',
                    quantity: Number(line.quantity),
                    referenceType: 'SALES_ORDER_DELETE',
                    referenceId: orderId
                }, t);
            }
        }
        // Delete all lines
        await SalesOrderLine.destroy({ where: { salesOrderId: orderId }, transaction: t });
        // Delete order
        await order.destroy({ transaction: t });
        await t.commit();
        return { deleted: true, id: orderId };
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

async function settleCreditPayment(orderId, params) {
    const order = await SalesOrder.findByPk(orderId, { include: [{ model: SalesOrderLine, as: 'lines' }] });
    if (!order) return null;
    if (order.status !== 'CONFIRMED') {
        throw new Error('Only confirmed invoices can be settled');
    }

    const {
        normalizePaymentLines,
        getOrderOutstanding,
        applyPaymentsToOrders,
    } = require('./settlementService');

    const paymentLines = normalizePaymentLines(params);
    const outstanding = getOrderOutstanding(order);
    if (outstanding <= 0) {
        throw new Error('This invoice has no outstanding balance to settle');
    }

    const totalPaying = paymentLines.reduce((s, l) => s + l.amount, 0);
    if (totalPaying <= 0) {
        throw new Error('At least one payment line with a valid amount is required');
    }
    if (totalPaying > outstanding + 0.01) {
        throw new Error(`Payment total (Rs. ${totalPaying}) exceeds outstanding balance (Rs. ${outstanding})`);
    }

    const t = await sequelize.transaction();
    try {
        const result = await applyPaymentsToOrders({
            orders: [order],
            paymentLines,
            customerId: order.customerId,
            notesPrefix: 'Credit settlement',
            transaction: t,
        });

        await t.commit();

        const { syncCementDailySummaryFromOrder } = require('./cementSummaryService');
        syncCementDailySummaryFromOrder(orderId).catch((err) =>
            console.error('Cement summary sync after settle:', err)
        );

        if (order.refId && !result.hasCheque) {
            payrollService.calculateCollectionCommission(order.refId).catch(err => console.error('Payroll error:', err));
        }

        return getSalesOrderById(orderId);
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

async function updateChequeStatus(orderId, status) {
    const order = await SalesOrder.findByPk(orderId);
    if (!order) return null;
    if (order.status !== 'CONFIRMED' || order.paymentType !== 'CHEQUE') {
        throw new Error('Can only update status of CHEQUE payments');
    }

    const chequeNumber = order.chequeNumber;
    const customerId = order.customerId;

    if (!chequeNumber) throw new Error('Order has no cheque number associated');

    if (status === 'CASHED' || status === 'RETURNED') {
        const chequeDateRaw = order.chequeDate;
        if (!chequeDateRaw) throw new Error('Cheque date is required before cashing or returning');
        const cd = String(chequeDateRaw).slice(0, 10);
        const now = new Date();
        const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        if (todayKey < cd) {
            throw new Error(`Cheque can only be cashed or returned on or after ${cd}`);
        }
    }

    // Find all unique salesOrderIds that were paid using this cheque
    // We check both the primary SalesOrder table (initial payment) and RefPayment table (later settlements)
    const [initialOrders, settlementPayments] = await Promise.all([
        SalesOrder.findAll({
            where: { customerId, chequeNumber, paymentType: 'CHEQUE', status: 'CONFIRMED' },
            attributes: ['id']
        }),
        RefPayment.findAll({
            where: { chequeNumber, paymentType: 'CHEQUE' },
            attributes: ['salesOrderId']
        })
    ]);

    const affectedOrderIds = new Set([
        ...initialOrders.map(o => o.id),
        ...settlementPayments.map(p => p.salesOrderId)
    ]);

    if (affectedOrderIds.size === 0) throw new Error('No orders found for this cheque number');

    const affectedOrders = await SalesOrder.findAll({
        where: { id: { [Op.in]: Array.from(affectedOrderIds) } }
    });

    const t = await sequelize.transaction();
    try {
        if (status === 'CASHED') {
            for (const o of affectedOrders) {
                await o.update({ chequeStatus: 'CASHED' }, { transaction: t });
            }
            await RefPayment.update(
                { status: 'CASHED' },
                { where: { chequeNumber, paymentType: 'CHEQUE' }, transaction: t }
            );
        } else if (status === 'RETURNED') {
            for (const o of affectedOrders) {
                let amountToReverse = 0;
                
                // If the order was originally a CHEQUE payment, reverse the whole paid amount
                if (o.paymentType === 'CHEQUE') {
                    amountToReverse = Number(o.paidAmount || 0);
                } else {
                    // Otherwise, find the specific settlement payments made with this cheque
                    const payments = await RefPayment.findAll({
                        where: {
                            salesOrderId: o.id,
                            chequeNumber,
                            paymentType: 'CHEQUE'
                        },
                        transaction: t
                    });
                    amountToReverse = payments.reduce((sum, p) => sum + Number(p.amount), 0);
                }

                if (amountToReverse > 0) {
                    await o.update({
                        chequeStatus: 'RETURNED',
                        creditAmount: Number(o.creditAmount || 0) + amountToReverse,
                        paidAmount: Math.max(0, Number(o.paidAmount || 0) - amountToReverse),
                        paymentType: (Math.max(0, Number(o.paidAmount || 0) - amountToReverse)) === 0 ? 'CREDIT' : 'PARTIAL'
                    }, { transaction: t });

                    // Record in RefPayment as a negative entry to show the return in payment history
                    await RefPayment.create({
                        salesOrderId: o.id,
                        amount: -amountToReverse,
                        paymentType: 'CHEQUE_RETURN',
                        chequeNumber: chequeNumber,
                        bank: o.bank,
                        notes: `Cheque #${chequeNumber} returned`,
                        status: 'RETURNED'
                    }, { transaction: t });

                    // Record in Financial Ledger as a DEBIT (to reverse the previous credit)
                    await financialLedgerService.recordEntry({
                        customerId: o.customerId,
                        type: 'CHEQUE_RETURN',
                        debit: amountToReverse,
                        referenceId: o.id,
                        referenceNo: o.invoiceNo,
                        description: `Cheque returned for ${o.invoiceNo} (No: ${chequeNumber})`,
                        date: new Date(),
                        refId: o.refId,
                        routeId: o.routeId,
                    }, t);
                }
            }
            await RefPayment.update(
                { status: 'RETURNED' },
                { where: { chequeNumber, paymentType: 'CHEQUE' }, transaction: t }
            );
        } else if (status === 'CASH') {
            // Special case: Mark as Cash (cheque was replaced by cash)
            for (const o of affectedOrders) {
                await o.update({ 
                    paymentType: 'CASH', 
                    chequeStatus: 'CASHED',
                    notes: (o.notes ? o.notes + ' ' : '') + `(Originally Cheque ${chequeNumber})`
                }, { transaction: t });
            }
            await RefPayment.update(
                { status: 'CASHED', paymentType: 'CASH' },
                { where: { chequeNumber, paymentType: 'CHEQUE' }, transaction: t }
            );
        } else {
            throw new Error('Invalid cheque status');
        }
        await t.commit();

        const { syncCementDailySummaryFromOrder } = require('./cementSummaryService');
        for (const o of affectedOrders) {
            syncCementDailySummaryFromOrder(o.id).catch((err) =>
                console.error('Cement summary sync after cheque status:', err)
            );
        }

        // Calculate collection commission if cashed
        if (status === 'CASHED' || status === 'CASH') {
            const uniqueRefIds = [...new Set(affectedOrders.map(o => o.refId).filter(Boolean))];
            for (const rId of uniqueRefIds) {
                payrollService.calculateCollectionCommission(rId).catch(err => console.error('Payroll error:', err));
            }
        }

        return getSalesOrderById(orderId);
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

/**
 * Generate a loading batch: assign a new loading code to N selected sales orders.
 */
async function generateLoadingBatch(orderIds) {
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
        throw new Error('At least one order ID is required');
    }

    const t = await sequelize.transaction();
    try {
        // Ensure sequences table + row exist (DDL outside transaction)
        await ensureSequencesTable();
        await sequelize.query(`INSERT INTO sequences (name, current_value) VALUES ('loading_batch', 0) ON DUPLICATE KEY UPDATE name = name`);
        // Increment and fetch loading_batch sequence
        await sequelize.query(
            `UPDATE sequences SET current_value = current_value + 1 WHERE name = 'loading_batch'`,
            { transaction: t }
        );
        const [rows] = await sequelize.query(
            `SELECT current_value AS val FROM sequences WHERE name = 'loading_batch'`,
            { transaction: t }
        );
        const val = Number(rows[0]?.val ?? 1);
        const loadingCode = `LD${String(val).padStart(4, '0')}`;

        // Bulk update selected orders
        await SalesOrder.update(
            { loadingCode },
            { where: { id: orderIds }, transaction: t }
        );

        await t.commit();
        return { loadingCode, orderCount: orderIds.length };
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

async function getSalesOrdersByIds(ids) {
    const { Op } = require('sequelize');
    const rows = await SalesOrder.findAll({
        where: { id: { [Op.in]: ids } },
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: Customer, as: 'customer', attributes: ['id', 'name', 'nic', 'mobile', 'address'] },
            { model: Route, as: 'route', attributes: ['id', 'name'] },
            { model: SalesOrderLine, as: 'lines', include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name', 'mrp', 'selling'] }] }
        ],
        order: [['id', 'ASC']],
    });
    return rows.map(r => toOrderResponse(r));
}

async function getSalesOrdersForReport(params = {}) {
    const { status, loadingCode, invoiceNo, warehouseId, routeId, customerId, paymentType, search, dateFrom, dateTo } = params;

    const where = {};
    if (status) where.status = status;
    if (loadingCode) where.loadingCode = loadingCode;
    if (warehouseId) where.warehouseId = Number(warehouseId);
    if (routeId) where.routeId = Number(routeId);
    if (customerId) where.customerId = Number(customerId);
    if (paymentType) where.paymentType = paymentType;
    if (invoiceNo) {
        where.invoiceNo = { [Op.like]: `%${invoiceNo}%` };
    } else if (search) {
        where.invoiceNo = { [Op.like]: `%${search}%` };
    }
    const createdAtFilter = buildCreatedAtFilter(dateFrom, dateTo);
    if (createdAtFilter) where.createdAt = createdAtFilter;

    const rows = await SalesOrder.findAll({
        where,
        order: [['id', 'DESC']],
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: Customer, as: 'customer', attributes: ['id', 'name', 'mobile'] },
            { model: Route, as: 'route', attributes: ['id', 'name'] },
            { 
                model: SalesOrderLine, 
                as: 'lines', 
                include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name'] }] 
            },
        ],
    });
    return rows.map(r => toOrderResponse(r));
}

async function getSalesOrderStats(params = {}) {
    const { status, loadingCode, invoiceNo, warehouseId, routeId, customerId, paymentType, search, dateFrom, dateTo } = params;

    const where = {};
    if (status) where.status = status;
    if (loadingCode) where.loadingCode = loadingCode;
    if (warehouseId) where.warehouseId = Number(warehouseId);
    if (routeId) where.routeId = Number(routeId);
    if (customerId) where.customerId = Number(customerId);
    if (paymentType) where.paymentType = paymentType;
    if (invoiceNo) {
        where.invoiceNo = { [Op.like]: `%${invoiceNo}%` };
    } else if (search) {
        where.invoiceNo = { [Op.like]: `%${search}%` };
    }
    const createdAtFilter = buildCreatedAtFilter(dateFrom, dateTo);
    if (createdAtFilter) where.createdAt = createdAtFilter;

    const orders = await SalesOrder.findAll({
        where,
        attributes: ['id', 'status', 'paymentType'],
        include: [{ model: SalesOrderLine, as: 'lines', attributes: ['quantity', 'unitPrice'] }],
    });

    let totalCount = orders.length;
    let totalValue = 0;
    let totalQuantity = 0;
    let pendingCount = 0;
    let pendingValue = 0;
    const byPaymentType = { CASH: 0, BANK: 0, CREDIT: 0, CHEQUE: 0 };
    const countByPaymentType = { CASH: 0, BANK: 0, CREDIT: 0, CHEQUE: 0 };

    for (const order of orders) {
        const orderTotal = (order.lines || []).reduce((sum, l) => sum + (Number(l.quantity) * Number(l.unitPrice)), 0);
        const orderQty = (order.lines || []).reduce((sum, l) => sum + Number(l.quantity || 0), 0);
        totalValue += orderTotal;
        totalQuantity += orderQty;
        if (order.status === 'PENDING') {
            pendingCount++;
            pendingValue += orderTotal;
        }
        if (order.paymentType && Object.prototype.hasOwnProperty.call(byPaymentType, order.paymentType)) {
            byPaymentType[order.paymentType] += orderTotal;
            countByPaymentType[order.paymentType]++;
        }
    }

    return { totalCount, totalValue, totalQuantity, pendingCount, pendingValue, byPaymentType, countByPaymentType };
}

async function settleBulk(params) {
    const { customerId, orderIds } = params;
    const {
        normalizePaymentLines,
        applyPaymentsToOrders,
    } = require('./settlementService');

    const paymentLines = normalizePaymentLines(params);
    if (!paymentLines.length) {
        throw new Error('At least one payment line is required');
    }

    const t = await sequelize.transaction();
    try {
        const where = {
            customerId,
            status: 'CONFIRMED',
            [Op.or]: [
                { creditAmount: { [Op.gt]: 0 } },
                { creditAmount: null, paymentType: { [Op.in]: ['CREDIT', 'PARTIAL'] } },
            ],
        };

        if (orderIds && orderIds.length > 0) {
            where.id = { [Op.in]: orderIds };
        }

        const orders = await SalesOrder.findAll({
            where,
            include: [{ model: SalesOrderLine, as: 'lines' }],
            order: [['createdAt', 'ASC'], ['id', 'ASC']],
            transaction: t,
        });

        const result = await applyPaymentsToOrders({
            orders,
            paymentLines,
            customerId,
            notesPrefix: 'Bulk settlement',
            transaction: t,
        });

        await t.commit();

        if (!result.hasCheque) {
            for (const rId of result.refIds) {
                payrollService.calculateCollectionCommission(rId).catch(err => console.error('Payroll error:', err));
            }
        }

        return {
            success: true,
            settledAmount: result.totalApplied,
            remainingAmount: result.remainingAmount,
            details: result.details,
        };
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

/**
 * Update invoice number and/or DO number on an existing sales order.
 */
async function updateOrderDetails(orderId, { invoiceNo, doNumber } = {}) {
    const order = await SalesOrder.findByPk(orderId);
    if (!order) return null;

    const updates = {};

    if (invoiceNo !== undefined) {
        const trimmed = String(invoiceNo).trim();
        if (!trimmed) throw new Error('Invoice number is required');
        if (trimmed !== order.invoiceNo) {
            const existing = await SalesOrder.findOne({ where: { invoiceNo: trimmed } });
            if (existing && existing.id !== Number(orderId)) {
                throw new Error(`Invoice number "${trimmed}" is already in use`);
            }
            updates.invoiceNo = trimmed;
        }
    }

    if (doNumber !== undefined) {
        const trimmed = doNumber == null ? '' : String(doNumber).trim();
        updates.doNumber = trimmed || null;
    }

    if (!Object.keys(updates).length) {
        return getSalesOrderById(orderId);
    }

    await order.update(updates);
    return getSalesOrderById(orderId);
}

/** Top customers by confirmed order count in a date range (default limit 5). */
async function getTopCustomersByOrders(params = {}) {
    const { dateFrom, dateTo, limit = 5, status = 'CONFIRMED' } = params;
    const { Ref } = require('../models');

    const where = {};
    if (status) where.status = status;
    const createdAtFilter = buildCreatedAtFilter(dateFrom, dateTo);
    if (createdAtFilter) where.createdAt = createdAtFilter;

    const orders = await SalesOrder.findAll({
        where,
        attributes: ['id', 'customerId', 'refId'],
        include: [
            { model: Customer, as: 'customer', attributes: ['id', 'name'] },
            { model: Ref, as: 'ref', attributes: ['id', 'name'] },
            { model: SalesOrderLine, as: 'lines', attributes: ['quantity'] },
        ],
    });

    const byCustomer = new Map();
    for (const order of orders) {
        const cid = order.customerId ?? 0;
        const customerName = order.customer?.name ?? 'No customer';
        let entry = byCustomer.get(cid);
        if (!entry) {
            entry = {
                customerId: cid || null,
                customerName,
                orderCount: 0,
                itemCount: 0,
                refCounts: new Map(),
            };
            byCustomer.set(cid, entry);
        }
        entry.orderCount += 1;
        entry.itemCount += (order.lines || []).reduce(
            (s, l) => s + Number(l.quantity || 0),
            0,
        );
        const refKey = order.refId ?? 0;
        const refName = order.ref?.name ?? '—';
        const prev = entry.refCounts.get(refKey);
        entry.refCounts.set(refKey, {
            refId: order.refId,
            refName,
            count: (prev?.count ?? 0) + 1,
        });
    }

    return [...byCustomer.values()]
        .map((e) => {
            let topRef = { refId: null, refName: '—', count: 0 };
            for (const r of e.refCounts.values()) {
                if (r.count > topRef.count) topRef = r;
            }
            return {
                customerId: e.customerId,
                customerName: e.customerName,
                refId: topRef.refId,
                refName: topRef.refName,
                orderCount: e.orderCount,
                itemCount: Math.round(e.itemCount * 100) / 100,
            };
        })
        .sort((a, b) => b.itemCount - a.itemCount || b.orderCount - a.orderCount)
        .slice(0, Math.min(Math.max(Number(limit) || 5, 1), 20));
}

module.exports = {
    listSalesOrders,
    getSalesOrderById,
    updateOrderDetails,
    initiateSalesOrder,
    addLine,
    removeLine,
    updateLine,
    confirmOrder,
    submitOrder,
    revokeOrder,
    deleteOrder,
    settleCreditPayment,
    settleBulk,
    updateChequeStatus,
    generateLoadingBatch,
    getSalesOrdersByIds,
    getSalesOrdersForReport,
    getSalesOrderStats,
    getTopCustomersByOrders,
};
