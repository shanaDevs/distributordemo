const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { Supplier, Expense, ExpenseCategory } = require('../models');

const SUPPLIER_PAYMENT_CATEGORY = 'Supplier Payment';
const SOURCE_TYPE = 'SUPPLIER_PAYMENT';

let _paymentCategoryId = null;

async function ensureSupplierPaymentCategory(transaction = null) {
    if (_paymentCategoryId) {
        const cat = await ExpenseCategory.findByPk(_paymentCategoryId, { transaction });
        if (cat) return cat;
    }
    let cat = await ExpenseCategory.findOne({
        where: { name: SUPPLIER_PAYMENT_CATEGORY },
        transaction,
    });
    if (!cat) {
        cat = await ExpenseCategory.create(
            {
                name: SUPPLIER_PAYMENT_CATEGORY,
                description: 'Cash/bank payments to suppliers — reduces supplier payable',
                parentId: null,
            },
            { transaction }
        );
    }
    _paymentCategoryId = cat.id;
    return cat;
}

function roundMoney(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
}

async function listSupplierPayments(supplierId, { page = 1, limit = 50 } = {}) {
    const supplier = await Supplier.findByPk(supplierId);
    if (!supplier) return null;

    const limitVal = Math.max(1, Math.min(100, Number(limit) || 50));
    const pageVal = Math.max(1, Number(page) || 1);

    const { count, rows } = await Expense.findAndCountAll({
        where: {
            supplierId,
            sourceType: SOURCE_TYPE,
        },
        order: [['expenseDate', 'DESC'], ['id', 'DESC']],
        limit: limitVal,
        offset: (pageVal - 1) * limitVal,
        attributes: [
            'id',
            'amount',
            'expenseDate',
            'notes',
            'paymentMethod',
            'referenceNumber',
            'createdAt',
            'updatedAt',
        ],
    });

    return {
        supplier: {
            id: supplier.id,
            name: supplier.name,
            outstandingBalance: Number(supplier.outstandingBalance) || 0,
        },
        items: rows,
        total: count,
        page: pageVal,
        limit: limitVal,
        totalPages: Math.ceil(count / limitVal) || 1,
    };
}

const METHOD_LABELS = {
    CASH: 'Cash',
    BANK: 'Bank',
    ONLINE: 'Online',
    CHEQUE: 'Cheque',
};

function normalizePaymentMethod(method) {
    if (!method) return 'Cash';
    const key = String(method).trim().toUpperCase();
    return METHOD_LABELS[key] || String(method).trim();
}

function mapSettlementLineToPayment(line, globalNotes) {
    const parts = [];
    if (line.bank) parts.push(String(line.bank).trim());
    if (line.notes) parts.push(String(line.notes).trim());
    if (globalNotes) parts.push(String(globalNotes).trim());
    const paymentType = String(line.paymentType || 'CASH').toUpperCase();
    let referenceNumber = line.chequeNumber || line.referenceNumber || null;
    if (!referenceNumber && line.bank && paymentType !== 'CHEQUE') {
        referenceNumber = line.bank;
    }
    const paymentDate =
        paymentType === 'CHEQUE' && line.chequeDate
            ? line.chequeDate
            : line.paymentDate || new Date().toISOString().slice(0, 10);

    return {
        amount: roundMoney(line.amount),
        paymentMethod: normalizePaymentMethod(line.paymentMethod || line.paymentType),
        referenceNumber: referenceNumber || null,
        notes: parts.length ? parts.join(' · ') : undefined,
        paymentDate,
    };
}

async function createSupplierPaymentExpense(supplier, fields, { userId, transaction } = {}) {
    const pay = roundMoney(fields.amount);
    if (pay <= 0) throw new Error('Payment amount must be greater than zero');

    const outstanding = Number(supplier.outstandingBalance) || 0;
    if (pay > outstanding + 0.01) {
        throw new Error(`Payment exceeds outstanding (${outstanding.toFixed(2)})`);
    }

    const category = await ensureSupplierPaymentCategory(transaction);
    const expenseDate = fields.paymentDate ? new Date(fields.paymentDate) : new Date();

    const expense = await Expense.create(
        {
            expenseCategoryId: category.id,
            supplierId: supplier.id,
            amount: pay,
            expenseDate,
            notes: fields.notes || `Payment to ${supplier.name}`,
            paymentMethod: fields.paymentMethod || 'Cash',
            referenceNumber: fields.referenceNumber || null,
            sourceType: SOURCE_TYPE,
            sourceId: null,
            createdBy: userId || null,
        },
        { transaction }
    );

    await supplier.decrement('outstandingBalance', { by: pay, transaction });
    return { expense, amountPaid: pay };
}

async function recordSupplierPayment(supplierId, { amount, paymentMethod = 'Cash', referenceNumber, notes, paymentDate, userId }) {
    const supplier = await Supplier.findByPk(supplierId);
    if (!supplier) return null;

    const result = await sequelize.transaction(async (transaction) => {
        const created = await createSupplierPaymentExpense(
            supplier,
            {
                amount,
                paymentMethod: normalizePaymentMethod(paymentMethod),
                referenceNumber,
                notes,
                paymentDate,
            },
            { userId, transaction }
        );
        await supplier.reload({ transaction });
        return created;
    });

    return {
        payment: result.expense,
        supplierId: supplier.id,
        amountPaid: result.amountPaid,
        outstandingBalance: Number(supplier.outstandingBalance) || 0,
    };
}

/** Record multiple payment methods in one transaction (same UX as customer settle). */
async function recordSupplierPaymentsBulk(supplierId, { payments = [], notes: globalNotes, userId }) {
    const supplier = await Supplier.findByPk(supplierId);
    if (!supplier) return null;

    if (!Array.isArray(payments) || payments.length === 0) {
        throw new Error('Add at least one payment');
    }

    const mapped = payments.map((line) => mapSettlementLineToPayment(line, globalNotes));
    const totalPay = roundMoney(mapped.reduce((sum, line) => sum + line.amount, 0));
    if (totalPay <= 0) throw new Error('Payment amount must be greater than zero');

    const outstanding = Number(supplier.outstandingBalance) || 0;
    if (totalPay > outstanding + 0.01) {
        throw new Error(`Total payment exceeds outstanding (${outstanding.toFixed(2)})`);
    }

    const createdPayments = [];

    await sequelize.transaction(async (transaction) => {
        for (const fields of mapped) {
            const { expense, amountPaid } = await createSupplierPaymentExpense(supplier, fields, {
                userId,
                transaction,
            });
            createdPayments.push({ payment: expense, amountPaid });
        }
        await supplier.reload({ transaction });
    });

    return {
        payments: createdPayments,
        supplierId: supplier.id,
        amountPaid: totalPay,
        outstandingBalance: Number(supplier.outstandingBalance) || 0,
    };
}

async function updateSupplierPayment(supplierId, paymentId, { amount, paymentMethod, referenceNumber, notes, paymentDate }) {
    const supplier = await Supplier.findByPk(supplierId);
    if (!supplier) return null;

    const expense = await Expense.findOne({
        where: { id: paymentId, supplierId, sourceType: SOURCE_TYPE },
    });
    if (!expense) return null;

    const oldAmount = roundMoney(expense.amount);
    const newAmount = amount !== undefined ? roundMoney(amount) : oldAmount;
    if (newAmount <= 0) throw new Error('Payment amount must be greater than zero');

    const outstanding = Number(supplier.outstandingBalance) || 0;
    const delta = newAmount - oldAmount;
    if (delta > 0 && delta > outstanding + 0.01) {
        throw new Error(`Increase exceeds outstanding (${outstanding.toFixed(2)})`);
    }

    await sequelize.transaction(async (transaction) => {
        if (delta !== 0) {
            if (delta > 0) {
                await supplier.decrement('outstandingBalance', { by: delta, transaction });
            } else {
                await supplier.increment('outstandingBalance', { by: -delta, transaction });
            }
        }

        await expense.update(
            {
                amount: newAmount,
                paymentMethod: paymentMethod !== undefined ? paymentMethod : expense.paymentMethod,
                referenceNumber: referenceNumber !== undefined ? referenceNumber : expense.referenceNumber,
                notes: notes !== undefined ? notes : expense.notes,
                expenseDate: paymentDate !== undefined ? new Date(paymentDate) : expense.expenseDate,
            },
            { transaction }
        );
        await supplier.reload({ transaction });
    });

    return {
        payment: expense,
        supplierId: supplier.id,
        outstandingBalance: Number(supplier.outstandingBalance) || 0,
    };
}

module.exports = {
    listSupplierPayments,
    recordSupplierPayment,
    recordSupplierPaymentsBulk,
    updateSupplierPayment,
    SOURCE_TYPE,
};
