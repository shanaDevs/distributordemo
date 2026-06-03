const { 
    PayrollEntry, 
    PayrollSettings, 
    PayrollTemplate,
    PayrollAdvance,
    SalesOrder, 
    RefPayment, 
    SalesOrderLine, 
    Ref 
} = require('../models');
const { Op } = require('sequelize');
const { sequelize } = require('../config/database');

/** Rs. 2 commission per product/unit on confirmed orders. */
const DEFAULT_ORDER_COMMISSION_RATE = 2;
/** Rs. 100 commission per Rs. 100,000 (1 lakh) collected. */
const DEFAULT_COLLECTION_COMMISSION_RATE = 100;
const DEFAULT_COLLECTION_THRESHOLD = 100000;

class PayrollService {
    /**
     * Calculate commission for a confirmed Sales Order (Rs. 2 per product unit by default).
     */
    async calculateOrderCommission(salesOrderId) {
        const order = await SalesOrder.findByPk(salesOrderId, {
            include: [
                { model: SalesOrderLine, as: 'lines' },
                { model: Ref, as: 'ref' }
            ]
        });

        if (!order || !order.refId || order.status !== 'CONFIRMED') return;

        const existing = await PayrollEntry.findOne({
            where: {
                refId: order.refId,
                type: 'ORDER_COMMISSION',
                relatedId: salesOrderId,
                relatedType: 'SalesOrder',
            },
        });
        if (existing) return;

        const settings = await this.getSettings(order.refId);
        let totalCommission = 0;
        const lineDetails = [];

        for (const line of order.lines) {
            let rate = Number(settings.orderCommissionRate) || DEFAULT_ORDER_COMMISSION_RATE;

            if (settings.dependentCommissions?.length) {
                const dependent = settings.dependentCommissions.find((dc) => dc.productId === line.productId);
                if (dependent) rate = Number(dependent.rate);
            }

            const qty = Number(line.quantity);
            const lineCommission = qty * rate;
            totalCommission += lineCommission;
            lineDetails.push({ productId: line.productId, qty, rate, amount: lineCommission });
        }

        if (totalCommission > 0) {
            await PayrollEntry.create({
                refId: order.refId,
                type: 'ORDER_COMMISSION',
                amount: Math.round(totalCommission * 100) / 100,
                status: 'GRANTED',
                relatedId: salesOrderId,
                relatedType: 'SalesOrder',
                month: new Date().toISOString().substring(0, 7),
                notes: `Order commission for ${order.invoiceNo}`,
                jsonDetails: {
                    orderId: order.id,
                    invoiceNo: order.invoiceNo,
                    loadingCode: order.loadingCode,
                    totalUnits: lineDetails.reduce((s, l) => s + l.qty, 0),
                    ratePerUnit: Number(settings.orderCommissionRate) || DEFAULT_ORDER_COMMISSION_RATE,
                    lines: lineDetails,
                },
            });
        }
    }

    /**
     * Sum all cashed collections for a ref (excludes pending cheques & credit).
     */
    async getTotalCashedCollections(refId) {
        const payments = await RefPayment.findAll({
            include: [{
                model: SalesOrder,
                as: 'salesOrder',
                where: { refId },
                attributes: ['id'],
            }],
            where: {
                status: 'CASHED',
                amount: { [Op.gt]: 0 },
                paymentType: { [Op.notIn]: ['CREDIT', 'CHEQUE_RETURN'] },
            },
            attributes: ['amount'],
        });

        return Math.round(payments.reduce((sum, p) => sum + Number(p.amount), 0) * 100) / 100;
    }

    /**
     * How much collection volume has already earned commission blocks.
     */
    async getGrantedCollectionVolume(refId) {
        const grantedEntries = await PayrollEntry.findAll({
            where: { refId, type: 'COLLECTION_COMMISSION' },
            attributes: ['jsonDetails'],
        });

        let total = 0;
        for (const entry of grantedEntries) {
            if (entry.jsonDetails?.collectionAmountProcessed) {
                total += Number(entry.jsonDetails.collectionAmountProcessed);
            }
        }
        return Math.round(total * 100) / 100;
    }

    /**
     * Collection commission progress — for partial payments show amount still needed for next Rs. 100.
     */
    async getCollectionCommissionStatus(refId) {
        const settings = await this.getSettings(refId);
        const threshold = Number(settings.collectionThreshold) || DEFAULT_COLLECTION_THRESHOLD;
        const commissionRate = Number(settings.collectionCommissionRate) || DEFAULT_COLLECTION_COMMISSION_RATE;

        const totalCashed = await this.getTotalCashedCollections(refId);
        const totalCollectionProcessed = await this.getGrantedCollectionVolume(refId);
        const remainingToProcess = Math.max(0, totalCashed - totalCollectionProcessed);
        const remainderTowardNextBlock = remainingToProcess % threshold;
        const amountNeededForNextCommission = threshold - remainderTowardNextBlock;
        const completeBlocksAvailable = Math.floor(remainingToProcess / threshold);
        const pendingCommissionAmount = completeBlocksAvailable * commissionRate;

        const grantedCommissionTotal = await PayrollEntry.sum('amount', {
            where: { refId, type: 'COLLECTION_COMMISSION' },
        }) || 0;

        return {
            threshold,
            commissionRate,
            totalCashed,
            totalCollectionProcessed,
            remainderTowardNextBlock,
            amountNeededForNextCommission: completeBlocksAvailable > 0 ? 0 : amountNeededForNextCommission,
            pendingCommissionAmount,
            totalCommissionGranted: Math.round(Number(grantedCommissionTotal) * 100) / 100,
            progressPercent: threshold > 0
                ? Math.round((remainderTowardNextBlock / threshold) * 100)
                : 0,
            summary: completeBlocksAvailable > 0
                ? `Rs. ${pendingCommissionAmount.toLocaleString()} commission ready to grant (${completeBlocksAvailable} block${completeBlocksAvailable > 1 ? 's' : ''})`
                : `Collect Rs. ${amountNeededForNextCommission.toLocaleString()} more for next Rs. ${commissionRate} commission`,
        };
    }

    /**
     * Grant collection commission blocks (Rs. 100 per Rs. 1 lakh collected by default).
     */
    async calculateCollectionCommission(refId) {
        const settings = await this.getSettings(refId);
        const threshold = Number(settings.collectionThreshold) || DEFAULT_COLLECTION_THRESHOLD;
        const commissionRate = Number(settings.collectionCommissionRate) || DEFAULT_COLLECTION_COMMISSION_RATE;

        const totalCashed = await this.getTotalCashedCollections(refId);
        const totalGrantedAmount = await this.getGrantedCollectionVolume(refId);
        const remainingToProcess = totalCashed - totalGrantedAmount;

        const commissionBlocks = Math.floor(remainingToProcess / threshold);

        if (commissionBlocks > 0) {
            const amountToGrant = commissionBlocks * commissionRate;
            const amountProcessed = commissionBlocks * threshold;

            await PayrollEntry.create({
                refId,
                type: 'COLLECTION_COMMISSION',
                amount: amountToGrant,
                status: 'GRANTED',
                month: new Date().toISOString().substring(0, 7),
                notes: `Collection commission: Rs. ${amountToGrant} for Rs. ${amountProcessed.toLocaleString()} collected`,
                jsonDetails: {
                    collectionAmountProcessed: amountProcessed,
                    threshold,
                    rate: commissionRate,
                    totalCashedSoFar: totalCashed,
                    blocksGranted: commissionBlocks,
                },
            });
        }

        return this.getCollectionCommissionStatus(refId);
    }

    /**
     * Recalculate all order + collection commissions for a ref.
     */
    async recalculateRefCommissions(refId) {
        const orders = await SalesOrder.findAll({
            where: { refId, status: 'CONFIRMED' },
            attributes: ['id'],
        });
        for (const order of orders) {
            await this.calculateOrderCommission(order.id);
        }
        await this.calculateCollectionCommission(refId);
        return this.getCollectionCommissionStatus(refId);
    }

    async getSettings(refId, userId = null) {
        const where = refId ? { refId } : { userId };
        let settings = await PayrollSettings.findOne({ where });

        if (!settings) {
            settings = await PayrollSettings.create({
                refId,
                userId,
                orderCommissionRate: DEFAULT_ORDER_COMMISSION_RATE,
                collectionCommissionRate: DEFAULT_COLLECTION_COMMISSION_RATE,
                collectionThreshold: DEFAULT_COLLECTION_THRESHOLD,
                allowances: [],
                deductions: [],
                dependentCommissions: [],
            });
        }
        return settings;
    }

    async processMonthlyPayroll(month, refId = null, userId = null) {
        const where = refId ? { refId } : { userId };
        const settings = await this.getSettings(refId, userId);

        const existing = await PayrollEntry.findOne({
            where: {
                ...where,
                type: 'BASE_SALARY',
                month,
            },
        });

        if (existing) return;

        await PayrollEntry.create({
            ...where,
            type: 'BASE_SALARY',
            amount: settings.baseSalary,
            status: 'GRANTED',
            month,
        });

        if (settings.allowances?.length) {
            for (const allowance of settings.allowances) {
                await PayrollEntry.create({
                    ...where,
                    type: 'ALLOWANCE',
                    amount: allowance.amount,
                    status: 'GRANTED',
                    month,
                    notes: allowance.label,
                });
            }
        }

        if (settings.deductions?.length) {
            for (const deduction of settings.deductions) {
                await PayrollEntry.create({
                    ...where,
                    type: 'DEDUCTION',
                    amount: -Math.abs(deduction.amount),
                    status: 'GRANTED',
                    month,
                    notes: deduction.label,
                });
            }
        }
    }

    async getTemplates() {
        return await PayrollTemplate.findAll();
    }

    async createTemplate(data) {
        return await PayrollTemplate.create(data);
    }

    async updateTemplate(id, data) {
        const template = await PayrollTemplate.findByPk(id);
        if (!template) throw new Error('Template not found');
        return await template.update(data);
    }

    async deleteTemplate(id) {
        const template = await PayrollTemplate.findByPk(id);
        if (!template) throw new Error('Template not found');
        return await template.destroy();
    }

    async applyTemplate(templateId, refId = null, userId = null) {
        const template = await PayrollTemplate.findByPk(templateId);
        if (!template) throw new Error('Template not found');

        const where = refId ? { refId } : { userId };
        let settings = await PayrollSettings.findOne({ where });

        const data = {
            designation: template.designation,
            baseSalary: template.baseSalary,
            orderCommissionRate: template.orderCommissionRate,
            collectionCommissionRate: template.collectionCommissionRate,
            collectionThreshold: template.collectionThreshold,
            allowances: template.allowances,
            deductions: template.deductions,
        };

        if (settings) {
            return await settings.update(data);
        }
        return await PayrollSettings.create({
            ...data,
            refId,
            userId,
        });
    }
}

module.exports = new PayrollService();
