const { PayrollEntry, PayrollSettings, PayrollAdvance, Ref, User, PayrollTemplate } = require('../models');
const payrollService = require('../services/PayrollService');
const { Op } = require('sequelize');
const { sequelize } = require('../config/database');

async function getSummary(req, res) {
    try {
        const { refId, userId, month } = req.query;
        const where = {};
        if (refId) where.refId = refId;
        if (userId) where.userId = userId;
        if (month) where.month = month;

        const entries = await PayrollEntry.findAll({
            where,
            order: [['createdAt', 'DESC']]
        });

        const stats = {
            totalGranted: entries.filter(e => e.status === 'GRANTED').reduce((sum, e) => sum + Number(e.amount), 0),
            totalPaid: entries.filter(e => e.status === 'PAID').reduce((sum, e) => sum + Number(e.amount), 0),
            pendingCommissions: entries.filter(e => e.status === 'PENDING').reduce((sum, e) => sum + Number(e.amount), 0)
        };

        const settings = await payrollService.getSettings(refId, userId);
        return res.json({ success: true, data: { entries, stats, settings } });
    } catch (e) {
        console.error('Payroll summary error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function getSettings(req, res) {
    try {
        const { refId, userId } = req.query;
        const settings = await payrollService.getSettings(refId, userId);
        return res.json({ success: true, data: settings });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function updateSettings(req, res) {
    try {
        const { id } = req.params;
        const settings = await PayrollSettings.findByPk(id);
        if (!settings) return res.status(404).json({ success: false, message: 'Settings not found' });

        await settings.update(req.body);
        return res.json({ success: true, data: settings });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function processMonthly(req, res) {
    try {
        const { month, refId, userId } = req.body;
        if (!month) return res.status(400).json({ success: false, message: 'Month is required (YYYY-MM)' });

        if (refId || userId) {
            await payrollService.processMonthlyPayroll(month, refId, userId);
        } else {
            // Process for all refs and users with settings
            const allSettings = await PayrollSettings.findAll();
            for (const s of allSettings) {
                await payrollService.processMonthlyPayroll(month, s.refId, s.userId);
            }
        }

        return res.json({ success: true, message: 'Payroll processed successfully' });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function markAsPaid(req, res) {
    try {
        const { entryIds } = req.body;
        await PayrollEntry.update({ status: 'PAID' }, {
            where: { id: { [Op.in]: entryIds } }
        });
        return res.json({ success: true, message: 'Marked as paid' });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

/**
 * POST /payroll/pay-salary
 * body: { month, refId?, userId? }
 * Marks all GRANTED entries for this employee+month as PAID.
 */
async function paySalary(req, res) {
    try {
        const { month, refId, userId } = req.body;
        if (!month) return res.status(400).json({ success: false, message: 'month is required' });
        if (!refId && !userId) return res.status(400).json({ success: false, message: 'refId or userId is required' });

        const where = { month, status: 'GRANTED' };
        if (refId) where.refId = Number(refId);
        else where.userId = Number(userId);

        const [count] = await PayrollEntry.update({ status: 'PAID' }, { where });
        return res.json({ success: true, message: `${count} entries marked as PAID`, count });
    } catch (e) {
        console.error('Pay salary error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function getAdvances(req, res) {
    try {
        const { status, refId, userId } = req.query;
        const where = {};
        if (status) where.status = status;
        if (refId) where.refId = refId;
        if (userId) where.userId = userId;

        const advances = await PayrollAdvance.findAll({
            where,
            include: [
                { model: Ref, as: 'ref', attributes: ['id', 'name'], required: false },
                { model: User, as: 'user', attributes: ['id', 'name', 'email'], required: false }
            ],
            order: [['createdAt', 'DESC']]
        });

        return res.json({ success: true, data: advances });
    } catch (e) {
        console.error('Get advances error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function requestAdvance(req, res) {
    try {
        const { amount, reason, date } = req.body;
        const refId = req.user.refId; // From auth middleware
        const userId = req.user.id;

        const advance = await PayrollAdvance.create({
            refId,
            userId,
            amount,
            reason,
            date: date || new Date().toISOString().split('T')[0],
            status: 'PENDING'
        });

        return res.status(201).json({ success: true, data: advance });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function approveAdvance(req, res) {
    try {
        const { id } = req.params;
        const { status } = req.body; // APPROVED or REJECTED
        const advance = await PayrollAdvance.findByPk(id);
        if (!advance) return res.status(404).json({ success: false, message: 'Advance not found' });

        await advance.update({ status });

        if (status === 'APPROVED') {
            // Create a payroll entry for the advance (negative amount)
            await PayrollEntry.create({
                refId: advance.refId,
                userId: advance.userId,
                type: 'ADVANCE',
                amount: -Math.abs(advance.amount),
                status: 'GRANTED',
                relatedId: advance.id,
                relatedType: 'PayrollAdvance',
                month: new Date().toISOString().substring(0, 7),
                notes: `Advance: ${advance.reason}`
            });
        }

        return res.json({ success: true, data: advance });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function getTemplates(req, res) {
    try {
        const templates = await payrollService.getTemplates();
        return res.json({ success: true, data: templates });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function createTemplate(req, res) {
    try {
        const template = await payrollService.createTemplate(req.body);
        return res.json({ success: true, data: template });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function updateTemplate(req, res) {
    try {
        const template = await payrollService.updateTemplate(req.params.id, req.body);
        return res.json({ success: true, data: template });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function deleteTemplate(req, res) {
    try {
        await payrollService.deleteTemplate(req.params.id);
        return res.json({ success: true, message: 'Template deleted' });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function applyTemplate(req, res) {
    try {
        const { templateId, refId, userId } = req.body;
        const settings = await payrollService.applyTemplate(templateId, refId, userId);
        return res.json({ success: true, data: settings });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

/**
 * GET /payroll/all-salaries?month=YYYY-MM
 * Returns all employees with their payroll settings + computed totals for a month.
 */
async function getAllSalaries(req, res) {
    try {
        const { month } = req.query;
        const targetMonth = month || new Date().toISOString().substring(0, 7);

        // Fetch all payroll settings joined with Ref and User
        const allSettings = await PayrollSettings.findAll({
            include: [
                { model: Ref, as: 'ref', attributes: ['id', 'name'], required: false },
                { model: User, as: 'user', attributes: ['id', 'name', 'email'], required: false }
            ]
        });

        // Fetch payroll entries for the target month
        const monthEntries = await PayrollEntry.findAll({
            where: { month: targetMonth }
        });

        const result = allSettings.map(s => {
            const plain = s.get({ plain: true });
            const isRef = !!plain.refId;
            const entityId = isRef ? plain.refId : plain.userId;
            const name = plain.ref?.name || plain.user?.name || `ID:${entityId}`;

            // Entries for this employee in the month
            const entries = monthEntries.filter(e =>
                isRef ? Number(e.refId) === entityId : Number(e.userId) === entityId
            );

            const baseSalary = Number(plain.baseSalary) || 0;
            const allowancesTotal = (plain.allowances || []).reduce((s, a) => s + Number(a.amount || 0), 0);
            const deductionsTotal = (plain.deductions || []).reduce((s, d) => s + Number(d.amount || 0), 0);
            
            // From processed entries
            const isProcessed = entries.some(e => e.type === 'BASE_SALARY');
            const orderComm = entries.filter(e => e.type === 'ORDER_COMMISSION').reduce((s, e) => s + Number(e.amount), 0);
            const collComm = entries.filter(e => e.type === 'COLLECTION_COMMISSION').reduce((s, e) => s + Number(e.amount), 0);
            const advances = entries.filter(e => e.type === 'ADVANCE').reduce((s, e) => s + Number(e.amount), 0);
            const entryDeductions = entries.filter(e => e.type === 'DEDUCTION').reduce((s, e) => s + Number(e.amount), 0);

            // Calculate total payable
            // If processed, we trust the entries (Base + Allowances + Deductions + Commissions + Advances)
            // If not processed, we project: (Base + Settings Allowances - Settings Deductions + Commissions + Advances)
            let totalPayable = 0;
            if (isProcessed) {
                totalPayable = entries.reduce((s, e) => s + Number(e.amount), 0);
            } else {
                const grossSalary = baseSalary + allowancesTotal - deductionsTotal;
                totalPayable = grossSalary + orderComm + collComm + advances;
            }

            return {
                settingsId: plain.id,
                entityId,
                entityType: isRef ? 'ref' : 'user',
                name,
                designation: plain.designation || null,
                baseSalary: isProcessed ? entries.filter(e => e.type === 'BASE_SALARY').reduce((s, e) => s + Number(e.amount), 0) : baseSalary,
                allowancesTotal: isProcessed ? entries.filter(e => e.type === 'ALLOWANCE').reduce((s, e) => s + Number(e.amount), 0) : allowancesTotal,
                deductionsTotal: isProcessed ? Math.abs(entries.filter(e => e.type === 'DEDUCTION').reduce((s, e) => s + Number(e.amount), 0)) : deductionsTotal,
                grossSalary: isProcessed ? (entries.filter(e => e.type === 'BASE_SALARY' || e.type === 'ALLOWANCE' || e.type === 'DEDUCTION').reduce((s, e) => s + Number(e.amount), 0)) : (baseSalary + allowancesTotal - deductionsTotal),
                orderComm,
                collComm,
                advances,
                totalPayable,
                isProcessed,
                allowances: plain.allowances || [],
                deductions: plain.deductions || [],
                orderCommissionRate: Number(plain.orderCommissionRate),
                collectionCommissionRate: Number(plain.collectionCommissionRate),
                collectionThreshold: Number(plain.collectionThreshold),
                collectionProgress: null,
            };
        });

        for (const row of result) {
            if (row.entityType === 'ref') {
                row.collectionProgress = await payrollService.getCollectionCommissionStatus(row.entityId);
            }
        }

        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('Get all salaries error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

/**
 * GET /payroll/salary-breakdown?month=YYYY-MM&refId=X or &userId=X
 * Returns all payroll entries for the employee in a month (for popup detail).
 */
async function getSalaryBreakdown(req, res) {
    try {
        const { month, refId, userId } = req.query;
        const targetMonth = month || new Date().toISOString().substring(0, 7);

        const where = { month: targetMonth };
        if (refId) where.refId = Number(refId);
        else if (userId) where.userId = Number(userId);
        else return res.status(400).json({ success: false, message: 'refId or userId required' });

        const entries = await PayrollEntry.findAll({
            where,
            order: [['createdAt', 'ASC']]
        });

        const settings = await PayrollSettings.findOne({
            where: refId ? { refId: Number(refId) } : { userId: Number(userId) }
        });

        const breakdown = {
            entries: entries.map(e => e.get({ plain: true })),
            settings: settings ? settings.get({ plain: true }) : null,
            collectionProgress: refId ? await payrollService.getCollectionCommissionStatus(Number(refId)) : null,
            totals: {
                baseSalary: entries.filter(e => e.type === 'BASE_SALARY').reduce((s, e) => s + Number(e.amount), 0),
                allowances: entries.filter(e => e.type === 'ALLOWANCE').reduce((s, e) => s + Number(e.amount), 0),
                deductions: entries.filter(e => e.type === 'DEDUCTION').reduce((s, e) => s + Math.abs(Number(e.amount)), 0),
                orderComm: entries.filter(e => e.type === 'ORDER_COMMISSION').reduce((s, e) => s + Number(e.amount), 0),
                collComm: entries.filter(e => e.type === 'COLLECTION_COMMISSION').reduce((s, e) => s + Number(e.amount), 0),
                advances: entries.filter(e => e.type === 'ADVANCE').reduce((s, e) => s + Math.abs(Number(e.amount)), 0),
                net: entries.reduce((s, e) => s + Number(e.amount), 0)
            }
        };

        return res.json({ success: true, data: breakdown });
    } catch (e) {
        console.error('Salary breakdown error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function downloadPaysheet(req, res) {
    try {
        const { month, refId, userId } = req.query;
        const targetMonth = month || new Date().toISOString().substring(0, 7);

        const where = { month: targetMonth };
        if (refId) where.refId = Number(refId);
        else if (userId) where.userId = Number(userId);
        else return res.status(400).json({ success: false, message: 'refId or userId required' });

        const entries = await PayrollEntry.findAll({ where, order: [['createdAt', 'ASC']] });
        const settings = await payrollService.getSettings(refId, userId);

        let name = 'Employee';
        let type = 'Staff';
        if (refId) {
            const r = await Ref.findByPk(refId);
            name = r?.name || name;
            type = 'Referral Agent';
        } else {
            const u = await User.findByPk(userId);
            name = u?.name || name;
        }

        const earnings = [
            ...entries.filter(e => e.amount > 0).map(e => ({ label: e.notes || e.type, amount: Number(e.amount).toLocaleString() }))
        ];
        const deductions = [
            ...entries.filter(e => e.amount < 0).map(e => ({ label: e.notes || e.type, amount: Math.abs(Number(e.amount)).toLocaleString() }))
        ];

        const gross = entries.filter(e => e.amount > 0).reduce((s, e) => s + Number(e.amount), 0);
        const totalDeductions = entries.filter(e => e.amount < 0).reduce((s, e) => s + Math.abs(Number(e.amount)), 0);
        const net = gross - totalDeductions;
        const allPaid = entries.length > 0 && entries.every(e => e.status === 'PAID');

        const pdfData = {
            month: targetMonth,
            employeeName: name,
            employeeType: type,
            generatedAt: new Date().toLocaleString(),
            paymentStatus: allPaid ? 'PAID' : 'PENDING',
            earnings,
            deductions,
            grossEarnings: gross.toLocaleString(),
            totalDeductions: totalDeductions.toLocaleString(),
            netPayable: net.toLocaleString()
        };

        const { renderPaysheetPdf } = require('../services/invoiceReportService');
        const pdf = await renderPaysheetPdf(pdfData);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=Payslip-${name}-${targetMonth}.pdf`);
        return res.send(pdf);
    } catch (e) {
        console.error('Download paysheet error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function getCommissionStatus(req, res) {
    try {
        const { refId } = req.query;
        if (refId) {
            const status = await payrollService.getCollectionCommissionStatus(Number(refId));
            return res.json({ success: true, data: status });
        }
        const refs = await Ref.findAll({ attributes: ['id', 'name'] });
        const data = [];
        for (const ref of refs) {
            const status = await payrollService.getCollectionCommissionStatus(ref.id);
            data.push({ refId: ref.id, name: ref.name, ...status });
        }
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Commission status error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function recalculateAll(req, res) {
    try {
        const refs = await Ref.findAll();
        for (const ref of refs) {
            await payrollService.recalculateRefCommissions(ref.id).catch(console.error);
        }
        return res.json({ success: true, message: 'Recalculated order and collection commissions for all refs' });
    } catch (e) {
        console.error('Recalculate error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

module.exports = {
    getSummary,
    getSettings,
    updateSettings,
    processMonthly,
    markAsPaid,
    getAdvances,
    requestAdvance,
    approveAdvance,
    getTemplates,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    applyTemplate,
    getAllSalaries,
    getSalaryBreakdown,
    paySalary,
    downloadPaysheet,
    recalculateAll,
    getCommissionStatus,
};
