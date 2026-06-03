const { Op, fn, col } = require('sequelize');
const COMPANY = require('../config/company');
const { RefPayment, SalesOrder, Customer, Ref } = require('../models');
const { buildXlsx } = require('./xlsxWriter');

function escHtml(s) {
    if (s == null || s === '') return '';
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatMoney(n) {
    const num = Number(n);
    if (isNaN(num)) return '0.00';
    return num.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(d) {
    if (!d) return '—';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function enrichChequeRow(plain, todayStr, in7Str, in30Str) {
    const cd = plain.chequeDate;
    let urgency = null;
    if (cd && plain.status === 'PENDING') {
        if (cd < todayStr) urgency = 'OVERDUE';
        else if (cd === todayStr) urgency = 'DUE_TODAY';
        else if (cd <= in7Str) urgency = 'DUE_SOON_7';
        else if (cd <= in30Str) urgency = 'DUE_SOON_30';
        else urgency = 'FUTURE';
    }
    return { ...plain, urgency };
}

async function fetchPaymentsForReport(filters = {}) {
    const { dateFrom, dateTo, search, tab } = filters;
    const where = {};
    const andConditions = [];

    if (tab === 'Cash & Bank') {
        where.paymentType = { [Op.in]: ['CASH', 'BANK', 'ONLINE'] };
    } else if (tab === 'Credit') {
        where.paymentType = 'CREDIT';
    } else if (tab === 'Returns') {
        andConditions.push({
            [Op.or]: [
                { paymentType: 'CHEQUE_RETURN' },
                { amount: { [Op.lt]: 0 } },
            ],
        });
    }

    if (dateFrom || dateTo) {
        where.createdAt = {};
        if (dateFrom) where.createdAt[Op.gte] = new Date(dateFrom);
        if (dateTo) {
            const end = new Date(dateTo);
            end.setHours(23, 59, 59, 999);
            where.createdAt[Op.lte] = end;
        }
    }

    if (search && search.trim()) {
        const term = `%${search.trim()}%`;
        andConditions.push({
            [Op.or]: [
                { '$salesOrder.invoice_no$': { [Op.like]: term } },
                { '$salesOrder.customer.name$': { [Op.like]: term } },
                { chequeNumber: { [Op.like]: term } },
                { bank: { [Op.like]: term } },
            ],
        });
    }

    if (andConditions.length) where[Op.and] = andConditions;

    const rows = await RefPayment.findAll({
        where,
        include: [
            {
                model: SalesOrder,
                as: 'salesOrder',
                attributes: ['id', 'invoiceNo', 'customerId', 'refId'],
                include: [
                    { model: Customer, as: 'customer', attributes: ['id', 'name'] },
                    { model: Ref, as: 'ref', attributes: ['id', 'name'] },
                ],
            },
        ],
        order: [['createdAt', 'DESC']],
        limit: 10000,
    });

    return rows.map((r) => r.get({ plain: true }));
}

async function fetchChequesForReport(filters = {}) {
    const { chequeStatus, chequeDateFrom, chequeDateTo, search } = filters;
    const where = { paymentType: 'CHEQUE' };

    if (chequeStatus && chequeStatus !== 'ALL') where.status = chequeStatus;
    if (chequeDateFrom || chequeDateTo) {
        where.chequeDate = {};
        if (chequeDateFrom) where.chequeDate[Op.gte] = chequeDateFrom;
        if (chequeDateTo) where.chequeDate[Op.lte] = chequeDateTo;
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
    const in7Str = in7.toISOString().slice(0, 10);
    const in30Str = in30.toISOString().slice(0, 10);

    const rows = await RefPayment.findAll({
        where,
        include: [
            {
                model: SalesOrder,
                as: 'salesOrder',
                attributes: ['id', 'invoiceNo'],
                include: [
                    { model: Customer, as: 'customer', attributes: ['id', 'name'] },
                    { model: Ref, as: 'ref', attributes: ['id', 'name'] },
                ],
            },
        ],
        order: [['chequeDate', 'ASC'], ['status', 'ASC']],
        limit: 10000,
    });

    return rows.map((r) => enrichChequeRow(r.get({ plain: true }), todayStr, in7Str, in30Str));
}

function resolvePeriodBounds(dateFrom, dateTo) {
    const todayStr = new Date().toISOString().slice(0, 10);
    const from = dateFrom || todayStr;
    const to = dateTo || dateFrom || todayStr;
    const periodStart = new Date(from);
    periodStart.setHours(0, 0, 0, 0);
    const periodEnd = new Date(to);
    periodEnd.setHours(23, 59, 59, 999);
    const label = from === to ? from : `${from} → ${to}`;
    return { from, to, periodStart, periodEnd, label };
}

async function aggregatePaymentSum(where) {
    const row = await RefPayment.findOne({
        where,
        attributes: [
            [fn('COUNT', col('id')), 'count'],
            [fn('SUM', col('amount')), 'total'],
        ],
        raw: true,
    });
    return {
        count: Number(row?.count ?? 0),
        total: Math.round(Number(row?.total ?? 0) * 100) / 100,
    };
}

/**
 * Daily income for filtered period: received (cash/bank + cashed cheques) and pending cheques to collect.
 */
async function getDailyIncomeStats({ dateFrom, dateTo, tab, allTime } = {}) {
    const focusCheques = tab === 'Cheques';
    const period = allTime
        ? { from: null, to: null, periodStart: null, periodEnd: null, label: 'All time' }
        : resolvePeriodBounds(dateFrom, dateTo);

    const { from, to, periodStart, periodEnd, label } = period;

    const cashBankWhere = {
        paymentType: { [Op.in]: ['CASH', 'BANK', 'ONLINE'] },
        status: 'CASHED',
        amount: { [Op.gt]: 0 },
    };
    if (periodStart && periodEnd) {
        cashBankWhere.createdAt = { [Op.between]: [periodStart, periodEnd] };
    }

    const chequesCashedWhere = {
        paymentType: 'CHEQUE',
        status: 'CASHED',
        amount: { [Op.gt]: 0 },
    };
    if (periodStart && periodEnd) {
        chequesCashedWhere.updatedAt = { [Op.between]: [periodStart, periodEnd] };
    }

    const chequesPendingWhere = {
        paymentType: 'CHEQUE',
        status: 'PENDING',
    };
    if (from && to) {
        chequesPendingWhere.chequeDate = { [Op.between]: [from, to] };
    }

    const cashBankReceived = focusCheques
        ? { count: 0, total: 0 }
        : await aggregatePaymentSum(cashBankWhere);

    const chequesCashed = await aggregatePaymentSum(chequesCashedWhere);

    const chequesPendingToReceive = await aggregatePaymentSum(chequesPendingWhere);

    const totalReceived = {
        count: cashBankReceived.count + chequesCashed.count,
        total: Math.round((cashBankReceived.total + chequesCashed.total) * 100) / 100,
    };

    return {
        periodLabel: label,
        dateFrom: from,
        dateTo: to,
        received: {
            cashBank: cashBankReceived,
            chequesCashed,
            total: totalReceived,
        },
        pendingToReceive: {
            chequesDue: chequesPendingToReceive,
        },
    };
}

function buildDailyIncomeSummaryHtml(dailyIncome) {
    if (!dailyIncome) return '';
    const d = dailyIncome;
    return `
      <div class="filter-bar" style="margin-bottom:16px">
        <b>Daily income · ${escHtml(d.periodLabel)}</b>
      </div>
      <div class="cards">
        <div class="card card-green">
          <div class="lbl">Total received</div>
          <div class="val">Rs. ${formatMoney(d.received.total.total)}</div>
          <div style="font-size:9px;color:#64748b;margin-top:4px">${d.received.total.count} payment(s)</div>
        </div>
        <div class="card card-blue">
          <div class="lbl">Cash & bank</div>
          <div class="val">Rs. ${formatMoney(d.received.cashBank.total)}</div>
          <div style="font-size:9px;color:#64748b;margin-top:4px">${d.received.cashBank.count} received</div>
        </div>
        <div class="card card-primary">
          <div class="lbl">Cheques cashed</div>
          <div class="val">Rs. ${formatMoney(d.received.chequesCashed.total)}</div>
          <div style="font-size:9px;color:#64748b;margin-top:4px">${d.received.chequesCashed.count} cheque(s)</div>
        </div>
        <div class="card card-amber">
          <div class="lbl">Pending to receive</div>
          <div class="val">Rs. ${formatMoney(d.pendingToReceive.chequesDue.total)}</div>
          <div style="font-size:9px;color:#64748b;margin-top:4px">${d.pendingToReceive.chequesDue.count} cheque(s) due</div>
        </div>
      </div>`;
}

function appendDailyIncomeToSummaryRows(summaryRows, dailyIncome) {
    if (!dailyIncome) return summaryRows;
    return [
        ...summaryRows,
        [],
        ['DAILY INCOME', dailyIncome.periodLabel],
        ['Total received (Rs.)', dailyIncome.received.total.total],
        ['Total received (count)', dailyIncome.received.total.count],
        ['Cash & bank received (Rs.)', dailyIncome.received.cashBank.total],
        ['Cash & bank (count)', dailyIncome.received.cashBank.count],
        ['Cheques cashed (Rs.)', dailyIncome.received.chequesCashed.total],
        ['Cheques cashed (count)', dailyIncome.received.chequesCashed.count],
        ['Pending cheques to receive (Rs.)', dailyIncome.pendingToReceive.chequesDue.total],
        ['Pending cheques (count)', dailyIncome.pendingToReceive.chequesDue.count],
        [],
    ];
}

async function fetchPaymentStats(dateFrom, dateTo) {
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

    return rows;
}

function buildFilterDesc(filters) {
    const parts = [];
    if (filters.reportTitle) parts.push(filters.reportTitle);
    if (filters.tab && filters.tab !== 'All Payments') parts.push(`Tab: ${filters.tab}`);
    if (filters.chequeStatus && filters.chequeStatus !== 'ALL') parts.push(`Cheque status: ${filters.chequeStatus}`);
    if (filters.search) parts.push(`Search: "${filters.search}"`);
    if (filters.dateFrom || filters.dateTo) {
        parts.push(`Payment date: ${filters.dateFrom || '…'} → ${filters.dateTo || '…'}`);
    }
    if (filters.chequeDateFrom || filters.chequeDateTo) {
        parts.push(`Cheque date: ${filters.chequeDateFrom || '…'} → ${filters.chequeDateTo || '…'}`);
    }
    return parts.length ? parts.join(' · ') : 'All records';
}

function statusBadgeHtml(status) {
    const map = {
        CASHED: { bg: '#dcfce7', fg: '#15803d', label: 'CASHED' },
        PENDING: { bg: '#fef3c7', fg: '#b45309', label: 'PENDING' },
        RETURNED: { bg: '#fee2e2', fg: '#b91c1c', label: 'RETURNED' },
    };
    const s = map[status] || { bg: '#f1f5f9', fg: '#64748b', label: status || '—' };
    return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:9px;font-weight:700;background:${s.bg};color:${s.fg}">${escHtml(s.label)}</span>`;
}

function urgencyLabel(u) {
    const map = {
        OVERDUE: 'Overdue',
        DUE_TODAY: 'Due today',
        DUE_SOON_7: '≤7 days',
        DUE_SOON_30: '≤30 days',
        FUTURE: 'Future',
    };
    return map[u] || '—';
}

function buildSummaryCards(statsRows, items, isCheque) {
    const totalAmount = items.reduce((s, i) => s + Number(i.amount || 0), 0);
    const byStatus = { PENDING: 0, CASHED: 0, RETURNED: 0 };
    if (isCheque) {
        for (const i of items) {
            if (byStatus[i.status] !== undefined) byStatus[i.status] += Number(i.amount || 0);
        }
        return `
      <div class="cards">
        <div class="card card-primary"><div class="lbl">Total cheques</div><div class="val">${items.length}</div></div>
        <div class="card card-amber"><div class="lbl">Pending value</div><div class="val">Rs. ${formatMoney(byStatus.PENDING)}</div></div>
        <div class="card card-green"><div class="lbl">Cashed value</div><div class="val">Rs. ${formatMoney(byStatus.CASHED)}</div></div>
        <div class="card card-red"><div class="lbl">Returned value</div><div class="val">Rs. ${formatMoney(byStatus.RETURNED)}</div></div>
      </div>`;
    }

    const byType = {};
    for (const r of statsRows || []) {
        const key = `${r.paymentType}-${r.status}`;
        byType[key] = Number(r.total || 0);
    }
    const cash = (byType['CASH-CASHED'] || 0) + (byType['BANK-CASHED'] || 0) + (byType['ONLINE-CASHED'] || 0);
    const chequePending = byType['CHEQUE-PENDING'] || 0;
    const credit = (byType['CREDIT-CASHED'] || 0) + (byType['CREDIT-PENDING'] || 0);

    return `
      <div class="cards">
        <div class="card card-primary"><div class="lbl">Transactions</div><div class="val">${items.length}</div></div>
        <div class="card card-green"><div class="lbl">List total</div><div class="val">Rs. ${formatMoney(totalAmount)}</div></div>
        <div class="card card-blue"><div class="lbl">Cash & bank</div><div class="val">Rs. ${formatMoney(cash)}</div></div>
        <div class="card card-amber"><div class="lbl">Cheque pending</div><div class="val">Rs. ${formatMoney(chequePending)}</div></div>
        <div class="card card-purple"><div class="lbl">Credit</div><div class="val">Rs. ${formatMoney(credit)}</div></div>
      </div>`;
}

function buildPaymentRowsHtml(items, isCheque) {
    if (!items.length) {
        return '<tr><td colspan="10" class="empty">No records match the selected filters.</td></tr>';
    }

    if (isCheque) {
        return items.map((c, idx) => `
      <tr class="${idx % 2 ? 'alt' : ''}">
        <td class="num">${idx + 1}</td>
        <td><b>${escHtml(c.chequeNumber || '—')}</b></td>
        <td>${escHtml(c.chequeDate || '—')}</td>
        <td>${escHtml(c.bank || '—')}</td>
        <td>${escHtml(c.salesOrder?.invoiceNo || '—')}</td>
        <td>${escHtml(c.salesOrder?.customer?.name || '—')}</td>
        <td>${escHtml(c.salesOrder?.ref?.name || '—')}</td>
        <td>${escHtml(urgencyLabel(c.urgency))}</td>
        <td>${statusBadgeHtml(c.status)}</td>
        <td class="num amt">Rs. ${formatMoney(c.amount)}</td>
      </tr>`).join('');
    }

    return items.map((p, idx) => `
      <tr class="${idx % 2 ? 'alt' : ''}">
        <td class="num">${idx + 1}</td>
        <td>${formatDate(p.createdAt)}</td>
        <td>${escHtml(p.salesOrder?.invoiceNo || '—')}</td>
        <td>${escHtml(p.salesOrder?.customer?.name || '—')}</td>
        <td>${escHtml(p.salesOrder?.ref?.name || '—')}</td>
        <td><b>${escHtml(p.paymentType || '—')}</b></td>
        <td>${statusBadgeHtml(p.status)}</td>
        <td>${escHtml(p.chequeNumber || '—')}</td>
        <td>${escHtml(p.bank || '—')}</td>
        <td class="num amt">Rs. ${formatMoney(p.amount)}</td>
      </tr>`).join('');
}

function buildPaymentCollectionsReportHtml({
    items,
    statsRows,
    filters,
    isCheque,
    dailyIncome,
    reportOptions = {},
}) {
    const showDailyIncome = reportOptions.showDailyIncome !== false;
    const showSummary = reportOptions.showSummary !== false;
    const showDetails = reportOptions.showDetails !== false;

    const filterDesc = buildFilterDesc(filters);
    const title = isCheque ? 'CHEQUE COLLECTIONS REPORT' : 'DAILY PAYMENT INCOME REPORT';
    const nowFormatted = escHtml(formatDate(new Date()) + ' ' + new Date().toLocaleTimeString());

    const tableHead = isCheque
        ? `<tr>
        <th>#</th><th>Cheque #</th><th>Cheque date</th><th>Bank</th>
        <th>Invoice</th><th>Customer</th><th>Ref</th><th>Urgency</th><th>Status</th><th class="num">Amount</th>
      </tr>`
        : `<tr>
        <th>#</th><th>Date</th><th>Invoice</th><th>Customer</th><th>Ref</th>
        <th>Type</th><th>Status</th><th>Cheque #</th><th>Bank</th><th class="num">Amount</th>
      </tr>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title} — ${escHtml(COMPANY.name)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', system-ui, Roboto, Helvetica, Arial, sans-serif;
      font-size: 11px; color: #0f172a; line-height: 1.45;
      background: linear-gradient(135deg, #e2e8f0 0%, #f8fafc 50%, #e2e8f0 100%);
      padding: 20px;
    }
    .no-print { max-width: 1100px; margin: 0 auto 14px; display: flex; justify-content: flex-end; gap: 8px; }
    .btn { padding: 10px 20px; border: none; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn-print { background: linear-gradient(135deg, #1e3a5f, #2563eb); color: #fff; box-shadow: 0 4px 14px rgba(37,99,235,.35); }
    .btn-close { background: #fff; border: 1px solid #cbd5e1; color: #475569; }
    .page {
      max-width: 1100px; margin: 0 auto; background: #fff;
      border-radius: 12px; overflow: hidden;
      box-shadow: 0 25px 50px -12px rgba(15,23,42,.15);
      border: 1px solid #e2e8f0;
    }
    .hero {
      background: linear-gradient(135deg, #0f172a 0%, #1e3a5f 45%, #1d4ed8 100%);
      color: #fff; padding: 24px 28px;
      display: flex; justify-content: space-between; align-items: flex-end; gap: 20px;
    }
    .hero h1 { font-size: 20px; font-weight: 800; letter-spacing: 0.02em; }
    .hero .tag { font-size: 11px; opacity: 0.85; margin-top: 4px; }
    .hero .report-title { text-align: right; }
    .hero .report-title h2 { font-size: 16px; font-weight: 800; letter-spacing: 0.08em; }
    .hero .report-title p { font-size: 10px; opacity: 0.8; margin-top: 4px; }
    .body { padding: 22px 28px 28px; }
    .filter-bar {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;
      padding: 12px 16px; margin-bottom: 18px; font-size: 10px; color: #64748b;
    }
    .filter-bar b { color: #0f172a; }
    .cards { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
    .card {
      flex: 1; min-width: 140px; border-radius: 10px; padding: 12px 16px;
      border: 1px solid #e2e8f0;
    }
    .card .lbl { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; }
    .card .val { font-size: 16px; font-weight: 800; margin-top: 4px; color: #0f172a; }
    .card-primary { background: linear-gradient(135deg, #eff6ff, #dbeafe); border-color: #93c5fd; }
    .card-green { background: linear-gradient(135deg, #ecfdf5, #d1fae5); border-color: #6ee7b7; }
    .card-amber { background: linear-gradient(135deg, #fffbeb, #fef3c7); border-color: #fcd34d; }
    .card-red { background: linear-gradient(135deg, #fef2f2, #fee2e2); border-color: #fca5a5; }
    .card-blue { background: linear-gradient(135deg, #eff6ff, #e0e7ff); border-color: #a5b4fc; }
    .card-purple { background: linear-gradient(135deg, #faf5ff, #ede9fe); border-color: #c4b5fd; }
    table { width: 100%; border-collapse: collapse; border-radius: 8px; overflow: hidden; }
    thead th {
      background: #0f172a; color: #f8fafc; padding: 10px 10px;
      text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700;
    }
    tbody td { padding: 9px 10px; border-bottom: 1px solid #f1f5f9; font-size: 10px; vertical-align: middle; }
    tbody tr.alt { background: #f8fafc; }
    tbody tr:hover { background: #f1f5f9; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .amt { font-weight: 700; color: #0f172a; }
    .empty { text-align: center; padding: 32px; color: #94a3b8; font-style: italic; }
    .footer {
      margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0;
      text-align: center; font-size: 9px; color: #94a3b8;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .page { box-shadow: none; border: none; border-radius: 0; }
      .no-print { display: none !important; }
      tbody tr:hover { background: inherit; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn btn-print" onclick="window.print()">Print / Save as PDF</button>
    <button class="btn btn-close" onclick="window.close()">Close</button>
  </div>
  <div class="page">
    <div class="hero">
      <div>
        <h1>${escHtml(COMPANY.name)}</h1>
        <p class="tag">${escHtml(COMPANY.tagline)} · ${escHtml(COMPANY.address)}</p>
      </div>
      <div class="report-title">
        <h2>${title}</h2>
        <p>Generated ${nowFormatted}</p>
      </div>
    </div>
    <div class="body">
      <div class="filter-bar"><b>Filters:</b> ${escHtml(filterDesc)}</div>
      ${showDailyIncome ? buildDailyIncomeSummaryHtml(dailyIncome) : ''}
      ${showSummary ? buildSummaryCards(statsRows, items, isCheque) : ''}
      ${
          showDetails
              ? `<table>
        <thead>${tableHead}</thead>
        <tbody>${buildPaymentRowsHtml(items, isCheque)}</tbody>
      </table>`
              : '<p class="empty" style="margin-top:12px">Transaction details omitted from this export.</p>'
      }
      <div class="footer">${escHtml(COMPANY.phones)} · Payment Collections Report · ${showDetails ? `${items.length} record(s)` : 'Summary only'}</div>
    </div>
  </div>
  <script>window.onload = function() { /* user clicks Print */ };</script>
</body>
</html>`;
}

function generatePaymentCollectionsReportXlsx({
    items,
    statsRows,
    filters,
    isCheque,
    dailyIncome,
    reportOptions = {},
}) {
    const showDailyIncome = reportOptions.showDailyIncome !== false;
    const showSummary = reportOptions.showSummary !== false;
    const showDetails = reportOptions.showDetails !== false;

    const filterDesc = buildFilterDesc(filters);
    const generatedAt = new Date().toLocaleString('en-LK');

    let summaryRows = [
        [COMPANY.name],
        [COMPANY.tagline],
        [isCheque ? 'Cheque Collections Report' : 'Daily Payment Income Report'],
        [filterDesc],
        ['Generated', generatedAt],
        [],
    ];
    if (showDailyIncome) {
        summaryRows = appendDailyIncomeToSummaryRows(summaryRows, dailyIncome);
    }

    if (isCheque) {
        const pending = items.filter((i) => i.status === 'PENDING');
        const cashed = items.filter((i) => i.status === 'CASHED');
        const returned = items.filter((i) => i.status === 'RETURNED');
        if (showSummary) {
            summaryRows.push(
                ['Total cheques', items.length],
                ['Pending count', pending.length],
                ['Pending amount (Rs.)', pending.reduce((s, i) => s + Number(i.amount || 0), 0)],
                ['Cashed count', cashed.length],
                ['Cashed amount (Rs.)', cashed.reduce((s, i) => s + Number(i.amount || 0), 0)],
                ['Returned count', returned.length],
                ['Returned amount (Rs.)', returned.reduce((s, i) => s + Number(i.amount || 0), 0)],
            );
        }

        const chequeHeaders = ['#', 'Cheque #', 'Cheque Date', 'Bank', 'Invoice', 'Customer', 'Ref', 'Urgency', 'Status', 'Amount (Rs.)'];
        const toChequeRow = (c, idx) => [
            idx + 1,
            c.chequeNumber || '',
            c.chequeDate || '',
            c.bank || '',
            c.salesOrder?.invoiceNo || '',
            c.salesOrder?.customer?.name || '',
            c.salesOrder?.ref?.name || '',
            urgencyLabel(c.urgency),
            c.status || '',
            Number(c.amount || 0),
        ];

        const sheets = [];
        if (showSummary || showDailyIncome) sheets.push({ name: 'Summary', rows: summaryRows });
        if (showDetails) {
            sheets.push({ name: 'All Cheques', rows: [chequeHeaders, ...items.map(toChequeRow)] });
            if (pending.length) sheets.push({ name: 'Pending', rows: [chequeHeaders, ...pending.map(toChequeRow)] });
            if (cashed.length) sheets.push({ name: 'Cashed', rows: [chequeHeaders, ...cashed.map(toChequeRow)] });
            if (returned.length) sheets.push({ name: 'Returned', rows: [chequeHeaders, ...returned.map(toChequeRow)] });
        }

        if (!sheets.length) {
            sheets.push({ name: 'Report', rows: summaryRows.length ? summaryRows : [['No sections selected']] });
        }

        return buildXlsx(sheets);
    }

    if (showSummary) {
        summaryRows.push(['Total transactions', items.length]);
        summaryRows.push(['Total amount (Rs.)', items.reduce((s, i) => s + Number(i.amount || 0), 0)]);
        for (const r of statsRows || []) {
            summaryRows.push([`${r.paymentType} (${r.status})`, Number(r.count), Number(r.total || 0)]);
        }
    }

    const payHeaders = ['#', 'Date', 'Invoice', 'Customer', 'Ref', 'Payment Type', 'Status', 'Cheque #', 'Bank', 'Amount (Rs.)'];
    const payRows = items.map((p, idx) => [
        idx + 1,
        formatDate(p.createdAt),
        p.salesOrder?.invoiceNo || '',
        p.salesOrder?.customer?.name || '',
        p.salesOrder?.ref?.name || '',
        p.paymentType || '',
        p.status || '',
        p.chequeNumber || '',
        p.bank || '',
        Number(p.amount || 0),
    ]);

    const sheets = [];
    if (showSummary || showDailyIncome) sheets.push({ name: 'Summary', rows: summaryRows });
    if (showDetails) sheets.push({ name: 'Transactions', rows: [payHeaders, ...payRows] });

    if (!sheets.length) {
        sheets.push({ name: 'Report', rows: summaryRows.length ? summaryRows : [['No sections selected']] });
    }

    return buildXlsx(sheets);
}

async function buildExportData(query) {
    const reportType = query.reportType === 'cheques' ? 'cheques' : 'collections';
    const filters = {
        reportTitle: reportType === 'cheques' ? 'Cheque Collections' : 'Payment Collections',
        tab: query.tab || 'All Payments',
        chequeStatus: query.chequeStatus || 'ALL',
        search: query.search || '',
        dateFrom: query.dateFrom || '',
        dateTo: query.dateTo || '',
        chequeDateFrom: query.chequeDateFrom || '',
        chequeDateTo: query.chequeDateTo || '',
    };

    const isCheque = reportType === 'cheques';
    const items = isCheque
        ? await fetchChequesForReport(filters)
        : await fetchPaymentsForReport(filters);

    const statsRows = await fetchPaymentStats(query.dateFrom, query.dateTo);
    const dailyIncome = await getDailyIncomeStats({
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        tab: query.tab,
    });

    return { items, statsRows, filters, isCheque, dailyIncome };
}

module.exports = {
    fetchPaymentsForReport,
    fetchChequesForReport,
    getDailyIncomeStats,
    buildPaymentCollectionsReportHtml,
    generatePaymentCollectionsReportXlsx,
    buildExportData,
};
