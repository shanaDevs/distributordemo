const { Op } = require('sequelize');
const { Supplier, Expense, ExpenseCategory } = require('../models');
const COMPANY = require('../config/company');
const { recordSupplierPayment } = require('./supplierPaymentService');

const LANWA_SUPPLIER_NAME = 'LANWA Cement (Factory)';
const CEMENT_PURCHASE_CATEGORY = 'Cement Purchase (LANWA)';

let _lanwaSupplierId = null;
let _cementCategoryId = null;

async function ensureLanwaSupplier(transaction = null) {
    if (_lanwaSupplierId) {
        const existing = await Supplier.findByPk(_lanwaSupplierId, { transaction });
        if (existing) return existing;
    }

    let supplier = await Supplier.findOne({
        where: {
            [Op.or]: [
                { name: LANWA_SUPPLIER_NAME },
                { name: { [Op.like]: '%LANWA%' } },
            ],
        },
        transaction,
    });

    if (!supplier) {
        supplier = await Supplier.create(
            {
                name: LANWA_SUPPLIER_NAME,
                category: 'Cement',
                address: COMPANY.lanwaFactoryAddress,
                phone: '047 22 44 444',
                terms: 'Primary cement supplier — auto-created. Fax: 047 22 44 445',
            },
            { transaction }
        );
    }

    _lanwaSupplierId = supplier.id;
    return supplier;
}

async function ensureCementPurchaseCategory(transaction = null) {
    if (_cementCategoryId) {
        const cat = await ExpenseCategory.findByPk(_cementCategoryId, { transaction });
        if (cat) return cat;
    }

    let cat = await ExpenseCategory.findOne({
        where: { name: CEMENT_PURCHASE_CATEGORY },
        transaction,
    });

    if (!cat) {
        cat = await ExpenseCategory.create(
            {
                name: CEMENT_PURCHASE_CATEGORY,
                description: 'Cement stock received from LANWA (GRN) — supplier payable',
                parentId: null,
            },
            { transaction }
        );
    }

    _cementCategoryId = cat.id;
    return cat;
}

/**
 * On GRN complete: book expense (P&L) and increase LANWA supplier outstanding (payable).
 */
async function recordGrnSupplierPayable({ grn, lines, transaction }) {
    const supplier = await ensureLanwaSupplier(transaction);
    const category = await ensureCementPurchaseCategory(transaction);

    const existing = await Expense.findOne({
        where: { sourceType: 'GRN', sourceId: grn.id },
        transaction,
    });
    if (existing) {
        return { skipped: true, expenseId: existing.id, amount: Number(existing.amount) };
    }

    let total = 0;
    const lineSummary = [];
    for (const line of lines) {
        const qty = Number(line.receivedQuantity) || 0;
        const unitCost = Number(line.costing ?? line.unitPrice) || 0;
        if (qty <= 0) continue;
        const lineTotal = qty * unitCost;
        total += lineTotal;
        const pname = line.product?.name || `Product #${line.productId}`;
        lineSummary.push(`${pname}: ${qty} × ${unitCost.toFixed(2)}`);
    }

    if (total <= 0) {
        return { skipped: true, amount: 0 };
    }

    const expense = await Expense.create(
        {
            expenseCategoryId: category.id,
            supplierId: supplier.id,
            amount: Math.round(total * 100) / 100,
            expenseDate: grn.grnDate ? new Date(grn.grnDate) : new Date(),
            notes: `LANWA cement GRN ${grn.grnNumber} — ${lineSummary.join('; ')}`,
            paymentMethod: 'Credit',
            referenceNumber: grn.grnNumber,
            sourceType: 'GRN',
            sourceId: grn.id,
            createdBy: null,
        },
        { transaction }
    );

    await supplier.increment('outstandingBalance', { by: total, transaction });

    return { expenseId: expense.id, amount: total, supplierId: supplier.id };
}

async function getLanwaSupplierSummary() {
    const supplier = await ensureLanwaSupplier();
    return {
        id: supplier.id,
        name: supplier.name,
        outstandingBalance: Number(supplier.outstandingBalance) || 0,
    };
}

/** Record cash/bank payment to LANWA — reduces supplier outstanding and books supplier payment expense. */
async function recordLanwaPayment({ amount, paymentMethod = 'Cash', referenceNumber, notes, paymentDate, userId }) {
    const supplier = await ensureLanwaSupplier();
    const result = await recordSupplierPayment(supplier.id, {
        amount,
        paymentMethod,
        referenceNumber,
        notes,
        paymentDate,
        userId,
    });
    return {
        supplierId: result.supplierId,
        amountPaid: result.amountPaid,
        outstandingBalance: result.outstandingBalance,
        paymentMethod,
        referenceNumber: referenceNumber || null,
        notes: notes || null,
        paymentDate: paymentDate || new Date().toISOString().slice(0, 10),
        expenseId: result.payment?.id,
    };
}

function resetLanwaCaches() {
    _lanwaSupplierId = null;
    _cementCategoryId = null;
}

module.exports = {
    ensureLanwaSupplier,
    ensureCementPurchaseCategory,
    recordGrnSupplierPayable,
    getLanwaSupplierSummary,
    recordLanwaPayment,
    resetLanwaCaches,
    LANWA_SUPPLIER_NAME,
};
