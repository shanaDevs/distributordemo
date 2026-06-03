const { RefPayment } = require('../models');
const financialLedgerService = require('./financialLedgerService');

const SETTLEMENT_TYPES = new Set(['CASH', 'BANK', 'ONLINE', 'CHEQUE']);

function normalizePaymentLines(params) {
    if (Array.isArray(params.payments) && params.payments.length > 0) {
        return params.payments
            .map((line) => ({
                paymentType: String(line.paymentType || '').toUpperCase(),
                amount: Math.round(Number(line.amount) * 100) / 100,
                chequeNumber: line.chequeNumber || null,
                chequeDate: line.chequeDate || null,
                bank: line.bank || null,
                notes: line.notes || null,
            }))
            .filter((l) => l.amount > 0);
    }
    if (params.paymentType && params.amount != null) {
        return [{
            paymentType: String(params.paymentType).toUpperCase(),
            amount: Math.round(Number(params.amount) * 100) / 100,
            chequeNumber: params.chequeNumber || null,
            chequeDate: params.chequeDate || null,
            bank: params.bank || null,
            notes: params.notes || 'Settlement',
        }];
    }
    return [];
}

function validatePaymentLine(line, label = 'Payment') {
    if (!line.paymentType || !SETTLEMENT_TYPES.has(line.paymentType)) {
        throw new Error(`${label}: valid payment type is required (Cash, Bank, Online, Cheque)`);
    }
    if (line.amount <= 0) {
        throw new Error(`${label}: amount must be greater than zero`);
    }
    if (line.paymentType === 'CHEQUE') {
        if (!line.chequeNumber) throw new Error(`${label}: cheque number is required`);
        if (!line.chequeDate) throw new Error(`${label}: cheque date is required`);
    }
}

function getOrderTotal(order) {
    return Math.round((order.lines || []).reduce(
        (sum, line) => sum + Number(line.quantity) * Number(line.unitPrice),
        0,
    ) * 100) / 100;
}

function getOrderOutstanding(order) {
    const total = getOrderTotal(order);
    const currentPaid = Math.round(Number(order.paidAmount || 0) * 100) / 100;
    return Math.max(0, Math.round((total - currentPaid) * 100) / 100);
}

async function applyPaymentsToOrders({
    orders,
    paymentLines,
    customerId,
    notesPrefix = 'Settlement',
    transaction,
}) {
    if (!paymentLines.length) {
        throw new Error('At least one payment line is required');
    }

    paymentLines.forEach((line, i) => validatePaymentLine(line, `Payment line ${i + 1}`));

    const initialTotal = paymentLines.reduce((s, l) => s + l.amount, 0);
    let remainingPool = Math.round(initialTotal * 100) / 100;
    const appliedByLine = paymentLines.map(() => 0);

    const orderStates = orders
        .map((order) => ({
            order,
            total: getOrderTotal(order),
            currentPaid: Math.round(Number(order.paidAmount || 0) * 100) / 100,
            outstanding: getOrderOutstanding(order),
            paidThisSession: 0,
            typesUsed: new Set(),
            chequeLines: [],
        }))
        .filter((s) => s.outstanding > 0);

    if (orderStates.length === 0) {
        throw new Error('No outstanding invoices found for this selection');
    }

    const logs = [];

    for (let li = 0; li < paymentLines.length; li++) {
        const line = paymentLines[li];
        let lineRemaining = line.amount;

        for (const state of orderStates) {
            if (lineRemaining <= 0) break;
            if (state.outstanding <= 0) continue;

            const toPay = Math.min(lineRemaining, state.outstanding);
            lineRemaining = Math.round((lineRemaining - toPay) * 100) / 100;
            state.outstanding = Math.round((state.outstanding - toPay) * 100) / 100;
            state.paidThisSession = Math.round((state.paidThisSession + toPay) * 100) / 100;
            state.typesUsed.add(line.paymentType);
            appliedByLine[li] = Math.round((appliedByLine[li] + toPay) * 100) / 100;

            if (line.paymentType === 'CHEQUE') {
                state.chequeLines.push(line);
            }

            await RefPayment.create({
                salesOrderId: state.order.id,
                amount: toPay,
                paymentType: line.paymentType,
                chequeNumber: line.paymentType === 'CHEQUE' ? line.chequeNumber : null,
                chequeDate: line.paymentType === 'CHEQUE' ? line.chequeDate : null,
                bank: ['CHEQUE', 'BANK', 'ONLINE'].includes(line.paymentType) ? (line.bank || null) : null,
                notes: line.notes || notesPrefix,
                status: line.paymentType === 'CHEQUE' ? 'PENDING' : 'CASHED',
            }, { transaction });

            logs.push({
                invoice: state.order.invoiceNo,
                applied: toPay,
                balance: state.outstanding,
                paymentType: line.paymentType,
            });
        }

        remainingPool = Math.round((remainingPool - (line.amount - lineRemaining)) * 100) / 100;
    }

    const totalApplied = Math.round((initialTotal - remainingPool) * 100) / 100;

    for (const state of orderStates) {
        if (state.paidThisSession <= 0) continue;

        const newPaidAmount = Math.round((state.currentPaid + state.paidThisSession) * 100) / 100;
        const newCreditAmount = Math.max(0, Math.round((state.total - newPaidAmount) * 100) / 100);
        const updateData = {
            paidAmount: newPaidAmount,
            creditAmount: newCreditAmount,
            paymentType: newCreditAmount > 0
                ? 'PARTIAL'
                : (state.typesUsed.size > 1 ? 'MIXED' : [...state.typesUsed][0]),
        };

        const uniqueCheques = [...new Set(state.chequeLines.map((c) => c.chequeNumber))];
        if (
            uniqueCheques.length === 1
            && state.chequeLines.length > 0
            && state.typesUsed.size === 1
            && state.typesUsed.has('CHEQUE')
        ) {
            const cl = state.chequeLines[0];
            updateData.chequeNumber = cl.chequeNumber;
            updateData.chequeDate = cl.chequeDate;
            updateData.bank = cl.bank;
            updateData.chequeStatus = 'PENDING';
        } else if (newCreditAmount <= 0 && !state.typesUsed.has('CHEQUE')) {
            updateData.chequeStatus = null;
            updateData.chequeNumber = null;
            updateData.chequeDate = null;
            updateData.bank = null;
        }

        await state.order.update(updateData, { transaction });
    }

    if (customerId) {
        for (let li = 0; li < paymentLines.length; li++) {
            if (appliedByLine[li] <= 0) continue;
            await financialLedgerService.recordEntry({
                customerId,
                type: 'PAYMENT',
                credit: appliedByLine[li],
                description: `${notesPrefix} (${paymentLines[li].paymentType})`,
                date: new Date(),
            }, transaction);
        }
    }

    return {
        totalApplied,
        remainingAmount: remainingPool,
        details: logs,
        hasCheque: paymentLines.some((l) => l.paymentType === 'CHEQUE'),
        refIds: [...new Set(orders.map((o) => o.refId).filter(Boolean))],
    };
}

module.exports = {
    normalizePaymentLines,
    validatePaymentLine,
    getOrderTotal,
    getOrderOutstanding,
    applyPaymentsToOrders,
};
