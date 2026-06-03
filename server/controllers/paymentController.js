const { Op, fn, col, literal } = require('sequelize');
const { sequelize } = require('../config/database');
const { RefPayment, SalesOrder, Customer, Ref, Route } = require('../models');
const paymentReportService = require('../services/paymentReportService');

function parseDateStart(dateStr) {
    if (!dateStr) return null;
    const d = new Date(`${dateStr}T00:00:00`);
    return isNaN(d.getTime()) ? null : d;
}

function parseDateEnd(dateStr) {
    if (!dateStr) return null;
    const d = new Date(`${dateStr}T23:59:59.999`);
    return isNaN(d.getTime()) ? null : d;
}

async function list(req, res) {
    try {
        const {
            paymentType,
            status,
            dateFrom,
            dateTo,
            search,
            page = 1,
            limit = 200,
        } = req.query;

        const andConditions = [];

        if (paymentType && paymentType !== 'ALL') {
            andConditions.push({ paymentType });
        }
        if (status && status !== 'ALL') {
            andConditions.push({ status });
        }

        const start = parseDateStart(dateFrom);
        const end = parseDateEnd(dateTo);
        if (start || end) {
            const createdAt = {};
            if (start) createdAt[Op.gte] = start;
            if (end) createdAt[Op.lte] = end;
            andConditions.push({ createdAt });
        }

        const searchTerm = search?.trim();
        const include = [
            {
                model: SalesOrder,
                as: 'salesOrder',
                attributes: ['id', 'invoiceNo', 'customerId', 'refId', 'routeId', 'chequeStatus', 'createdAt'],
                required: !!searchTerm,
                include: [
                    {
                        model: Customer,
                        as: 'customer',
                        attributes: ['id', 'name', 'mobile'],
                        required: false,
                    },
                    { model: Ref, as: 'ref', attributes: ['id', 'name'], required: false },
                ],
            },
        ];

        if (searchTerm) {
            const term = `%${searchTerm}%`;
            andConditions.push({
                [Op.or]: [
                    { '$salesOrder.invoice_no$': { [Op.like]: term } },
                    { '$salesOrder.customer.name$': { [Op.like]: term } },
                    { chequeNumber: { [Op.like]: term } },
                    { bank: { [Op.like]: term } },
                ],
            });
        }

        const where = andConditions.length ? { [Op.and]: andConditions } : {};

        const offset = (Number(page) - 1) * Number(limit);

        const { rows, count } = await RefPayment.findAndCountAll({
            where,
            include,
            distinct: true,
            col: 'id',
            subQuery: false,
            order: [['createdAt', 'DESC']],
            limit: Number(limit),
            offset,
        });

        return res.json({
            success: true,
            data: {
                items: rows,
                total: count,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(count / Number(limit)) || 1,
            },
        });
    } catch (e) {
        console.error('Payment list error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function stats(req, res) {
    try {
        const { dateFrom, dateTo } = req.query;

        const dateWhere = {};
        if (dateFrom || dateTo) {
            dateWhere.createdAt = {};
            if (dateFrom) dateWhere.createdAt[Op.gte] = new Date(dateFrom);
            if (dateTo) {
                const end = new Date(dateTo);
                end.setHours(23, 59, 59, 999);
                dateWhere.createdAt[Op.lte] = end;
            }
        }

        const rows = await RefPayment.findAll({
            where: dateWhere,
            attributes: [
                'paymentType',
                'status',
                [fn('COUNT', col('id')), 'count'],
                [fn('SUM', col('amount')), 'total'],
            ],
            group: ['paymentType', 'status'],
            raw: true,
        });

        // Cheques near expiry (chequeDate within next 30 days, status PENDING)
        const today = new Date();
        const todayStr = today.toISOString().slice(0, 10);
        const in30 = new Date();
        in30.setDate(today.getDate() + 30);

        const nearExpiry = await RefPayment.count({
            where: {
                paymentType: 'CHEQUE',
                status: 'PENDING',
                chequeDate: { [Op.between]: [today.toISOString().slice(0, 10), in30.toISOString().slice(0, 10)] },
            },
        });

        const overdue = await RefPayment.count({
            where: {
                paymentType: 'CHEQUE',
                status: 'PENDING',
                chequeDate: { [Op.lt]: today.toISOString().slice(0, 10) },
            },
        });

        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);

        const [dueTodayRow, cashedTodayRow, overdueRow] = await Promise.all([
            RefPayment.findOne({
                where: {
                    paymentType: 'CHEQUE',
                    status: 'PENDING',
                    chequeDate: todayStr,
                },
                attributes: [
                    [fn('COUNT', col('id')), 'count'],
                    [fn('SUM', col('amount')), 'total'],
                ],
                raw: true,
            }),
            RefPayment.findOne({
                where: {
                    paymentType: 'CHEQUE',
                    status: 'CASHED',
                    updatedAt: { [Op.between]: [todayStart, todayEnd] },
                },
                attributes: [
                    [fn('COUNT', col('id')), 'count'],
                    [fn('SUM', col('amount')), 'total'],
                ],
                raw: true,
            }),
            RefPayment.findOne({
                where: {
                    paymentType: 'CHEQUE',
                    status: 'PENDING',
                    chequeDate: { [Op.lt]: todayStr },
                },
                attributes: [
                    [fn('COUNT', col('id')), 'count'],
                    [fn('SUM', col('amount')), 'total'],
                ],
                raw: true,
            }),
        ]);

        const overdueCount = Number(overdueRow?.count ?? overdue);
        const chequeToday = {
            dueToday: {
                count: Number(dueTodayRow?.count ?? 0),
                total: Number(dueTodayRow?.total ?? 0),
            },
            cashedToday: {
                count: Number(cashedTodayRow?.count ?? 0),
                total: Number(cashedTodayRow?.total ?? 0),
            },
            overdue: {
                count: overdueCount,
                total: Number(overdueRow?.total ?? 0),
            },
        };

        // Daily totals for chart period (defaults to last 30 days if no range given)
        const dailyWhere = {
            status: { [Op.ne]: 'RETURNED' },
            amount: { [Op.gt]: 0 },
        };
        if (dateFrom || dateTo) {
            dailyWhere.createdAt = {};
            if (dateFrom) {
                const start = new Date(dateFrom);
                start.setHours(0, 0, 0, 0);
                dailyWhere.createdAt[Op.gte] = start;
            }
            if (dateTo) {
                const end = new Date(dateTo);
                end.setHours(23, 59, 59, 999);
                dailyWhere.createdAt[Op.lte] = end;
            }
        } else {
            const thirtyAgo = new Date();
            thirtyAgo.setDate(thirtyAgo.getDate() - 30);
            dailyWhere.createdAt = { [Op.gte]: thirtyAgo };
        }

        const daily = await RefPayment.findAll({
            where: dailyWhere,
            attributes: [
                [fn('DATE', col('created_at')), 'day'],
                'paymentType',
                [fn('SUM', col('amount')), 'total'],
            ],
            group: [fn('DATE', col('created_at')), 'paymentType'],
            order: [[fn('DATE', col('created_at')), 'ASC']],
            raw: true,
        });

        const dailyIncome = await paymentReportService.getDailyIncomeStats({
            dateFrom,
            dateTo,
            tab: req.query.tab,
            allTime: req.query.allTime === 'true' || req.query.scope === 'all',
        });

        return res.json({ success: true, data: { rows, nearExpiry, overdue, daily, chequeToday, dailyIncome } });
    } catch (e) {
        console.error('Payment stats error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function cheques(req, res) {
    try {
        const { status = 'ALL', dateFrom, dateTo, search, page = 1, limit = 100 } = req.query;

        const where = { paymentType: 'CHEQUE' };
        if (status !== 'ALL') where.status = status;
        if (dateFrom || dateTo) {
            where.chequeDate = {};
            if (dateFrom) where.chequeDate[Op.gte] = dateFrom;
            if (dateTo) where.chequeDate[Op.lte] = dateTo;
        }
        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            where[Op.or] = [
                { chequeNumber: { [Op.like]: term } },
                { bank: { [Op.like]: term } },
                { '$salesOrder.invoice_no$': { [Op.like]: term } },
                { '$salesOrder.customer.name$': { [Op.like]: term } },
            ];
        }

        const today = new Date();
        const todayStr = today.toISOString().slice(0, 10);
        const in7 = new Date();
        in7.setDate(in7.getDate() + 7);
        const in30 = new Date();
        in30.setDate(in30.getDate() + 30);

        const offset = (Number(page) - 1) * Number(limit);

        const { rows, count } = await RefPayment.findAndCountAll({
            where,
            include: [
                {
                    model: SalesOrder,
                    as: 'salesOrder',
                    attributes: ['id', 'invoiceNo', 'customerId', 'refId', 'chequeStatus'],
                    include: [
                        { model: Customer, as: 'customer', attributes: ['id', 'name', 'mobile'] },
                        { model: Ref, as: 'ref', attributes: ['id', 'name'] },
                    ],
                },
            ],
            order: [
                ['status', 'ASC'],
                ['chequeDate', 'ASC'],
            ],
            limit: Number(limit),
            offset,
        });

        const enriched = rows.map((p) => {
            const plain = p.get({ plain: true });
            const cd = plain.chequeDate;
            let urgency = null;
            let canAct = false;
            if (cd && plain.status === 'PENDING') {
                if (cd < todayStr) urgency = 'OVERDUE';
                else if (cd === todayStr) urgency = 'DUE_TODAY';
                else if (cd <= in7.toISOString().slice(0, 10)) urgency = 'DUE_SOON_7';
                else if (cd <= in30.toISOString().slice(0, 10)) urgency = 'DUE_SOON_30';
                else urgency = 'FUTURE';
                canAct = cd <= todayStr;
            }
            return { ...plain, urgency, canAct };
        });

        return res.json({
            success: true,
            data: {
                items: enriched,
                total: count,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(count / Number(limit)) || 1,
            },
        });
    } catch (e) {
        console.error('Cheques error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

function parseExportFlag(val, defaultVal = true) {
    if (val === undefined || val === null || val === '') return defaultVal;
    const s = String(val).toLowerCase();
    return s === 'true' || s === '1' || s === 'yes';
}

async function exportReport(req, res) {
    try {
        const { format = 'pdf' } = req.query;
        const reportOptions = {
            showDailyIncome: parseExportFlag(req.query.showDailyIncome, true),
            showSummary: parseExportFlag(req.query.showSummary, true),
            showDetails: parseExportFlag(req.query.showDetails, true),
        };

        if (!reportOptions.showDailyIncome && !reportOptions.showSummary && !reportOptions.showDetails) {
            return res.status(400).json({
                success: false,
                message: 'Select at least one report section to export',
            });
        }

        const { items, statsRows, filters, isCheque, dailyIncome } = await paymentReportService.buildExportData(req.query);

        const hasIncome =
            reportOptions.showDailyIncome &&
            dailyIncome &&
            (dailyIncome.received.total.count > 0 || dailyIncome.pendingToReceive.chequesDue.count > 0);

        const hasDetailRows = reportOptions.showDetails && items.length > 0;
        const hasSummaryOnly = reportOptions.showSummary && !reportOptions.showDetails;

        if (!hasDetailRows && !hasIncome && !hasSummaryOnly) {
            return res.status(404).json({ success: false, message: 'No records match the current filters' });
        }

        const date = new Date().toISOString().slice(0, 10);
        const prefix = isCheque ? 'cheque-collections' : 'payment-collections';

        if (format === 'excel' || format === 'xlsx') {
            const buffer = paymentReportService.generatePaymentCollectionsReportXlsx({
                items,
                statsRows,
                filters,
                isCheque,
                dailyIncome,
                reportOptions,
            });
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', `attachment; filename="${prefix}-report-${date}.xlsx"`);
            return res.send(buffer);
        }

        const html = paymentReportService.buildPaymentCollectionsReportHtml({
            items,
            statsRows,
            filters,
            isCheque,
            dailyIncome,
            reportOptions,
        });
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Disposition', `inline; filename="${prefix}-report-${date}.html"`);
        return res.send(html);
    } catch (e) {
        console.error('Payment export error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to generate report' });
    }
}

module.exports = { list, stats, cheques, exportReport };
