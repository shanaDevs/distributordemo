const multer = require('multer');
const COMPANY = require('../config/company');
const XLSX = require('xlsx');
const { Op, fn, col, literal } = require('sequelize');
const CementDailySummary = require('../models/CementDailySummary');
const { buildCementExcel } = require('../services/cementExcelExport');
const {
    normalizeBatchName,
    saveUploadedBatchFile,
    regenerateBatchExcelFile,
} = require('../services/cementBatchFileService');
const { importCementOrders } = require('../services/cementImportService');
const {
    listFromSalesOrders,
    getStatsFromSalesOrders,
    getBatchesFromSystem,
    buildCementOrderWhere,
    ensureCementRefs,
} = require('../services/cementSummaryService');

// ── Multer (memory storage so we can parse the buffer) ───────────────────────
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const uploadMiddleware = upload.single('file');

// ── Helpers ──────────────────────────────────────────────────────────────────

function parseExcelDate(val) {
    if (val === null || val === undefined) return null;
    if (typeof val === 'number') {
        // Excel serial → JS date
        const ms = (val - 25569) * 86400 * 1000;
        const d = new Date(ms);
        const dd = String(d.getUTCDate()).padStart(2, '0');
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
        const yyyy = d.getUTCFullYear();
        return `${dd}/${mm}/${yyyy}`;
    }
    if (typeof val === 'string') return val.trim() || null;
    return null;
}

function isSubtotalRow(row) {
    // Subtotal rows: customer_name col is null/empty, or row contains only numbers
    const cust = row[1];
    if (cust === null || cust === undefined || String(cust).trim() === '') return true;
    const upper = String(cust).trim().toUpperCase();
    if (upper === 'TOTAL' || upper === 'CUSTOMER NAME' || upper.startsWith('CUSTOMER NAME')) return true;
    if (typeof cust === 'number') return true;
    return false;
}

function parseSheet(ws, sheetName, batchName) {
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
    if (!rows || rows.length === 0) return [];

    // Find the header row (contains "CUSTOMER NAME" or "DATE")
    let headerRowIdx = -1;
    let headerIndices = { date: 0, customer: 1, bill: 2, qty: 3, price: 4, total: 5, received: 6, balance: 7, dueDays: 8 };

    for (let i = 0; i < Math.min(rows.length, 10); i++) {
        const r = rows[i];
        const hasCustomer = r && r.some(c => c && String(c).toUpperCase().includes('CUSTOMER'));
        if (hasCustomer) {
            headerRowIdx = i;
            // Dynamically detect column positions
            r.forEach((cell, idx) => {
                if (!cell) return;
                const u = String(cell).toUpperCase().trim();
                if (u === 'DATE') headerIndices.date = idx;
                if (u.includes('CUSTOMER')) headerIndices.customer = idx;
                if (u.includes('BILL')) headerIndices.bill = idx;
                if (u.includes('TOTAL QTY') || u === 'QTY') headerIndices.qty = idx;
                if ((u.includes('BAG') && u.includes('PRICE')) || u.includes('PEICE') || u.includes('PRICE')) {
                    headerIndices.price = idx;
                }
                if (u.includes('TOTAL') && u.includes('AMOUNT') && headerIndices.total === 5) headerIndices.total = idx;
                if (u.includes('RECEIVED') || u.includes('PAID')) headerIndices.received = idx;
                if (u === 'BALANCE') headerIndices.balance = idx;
                if (u.includes('DAYS') || u.includes('DUE')) headerIndices.dueDays = idx;
            });
            break;
        }
    }

    const dataStart = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
    const records = [];

    for (let i = dataStart; i < rows.length; i++) {
        const row = rows[i];
        if (!row || !row.some(c => c !== null && c !== undefined && c !== '')) continue;
        if (isSubtotalRow(row)) continue;

        const customerName = String(row[headerIndices.customer] || '').trim();
        if (!customerName) continue;
        if (customerName.toUpperCase() === 'TOTAL') continue;

        const reportDate = parseExcelDate(row[headerIndices.date]);
        const billNo = row[headerIndices.bill] != null ? String(row[headerIndices.bill]).trim() : null;
        const totalQty = parseFloat(row[headerIndices.qty]) || 0;
        const bagPrice = parseFloat(row[headerIndices.price]) || 0;
        const totalAmount = parseFloat(row[headerIndices.total]) || 0;
        const receivedAmount = parseFloat(row[headerIndices.received]) || 0;
        const balanceRaw = row[headerIndices.balance];
        let balance;
        if (balanceRaw !== null && balanceRaw !== undefined && !isNaN(parseFloat(balanceRaw))) {
            balance = parseFloat(balanceRaw);
            // If the parsed balance is 0 but math says otherwise, trust the math —
            // some sheets leave the balance cell blank or 0 on subtotal-adjacent rows
            if (balance === 0 && totalAmount > 0 && totalAmount - receivedAmount > 0.01) {
                balance = Math.round((totalAmount - receivedAmount) * 100) / 100;
            }
        } else {
            balance = Math.max(Math.round((totalAmount - receivedAmount) * 100) / 100, 0);
        }
        const dueDaysLabel = row[headerIndices.dueDays] != null ? String(row[headerIndices.dueDays]).trim() : null;

        records.push({
            reportDate,
            customerName,
            billNo,
            totalQty,
            bagPrice,
            totalAmount,
            receivedAmount,
            balance,
            salesRep: sheetName.trim(),
            importBatch: batchName,
            dueDaysLabel: dueDaysLabel || null,
        });
    }

    return records;
}

// ── Controllers ───────────────────────────────────────────────────────────────

async function importExcel(req, res) {
    uploadMiddleware(req, res, async (err) => {
        if (err) return res.status(400).json({ success: false, message: err.message });
        if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });

        try {
            const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
            const batchName = normalizeBatchName(req.body.batchName || req.file.originalname || 'import');

            // Replace snapshot rows for this file (same name = same import file, not a new batch)
            await CementDailySummary.destroy({ where: { importBatch: batchName } });

            saveUploadedBatchFile(batchName, req.file.buffer);

            let totalInserted = 0;
            const sheetResults = [];
            const allRecords = [];   // collect all records across sheets for order creation

            for (const sheetName of wb.SheetNames) {
                // Skip obvious non-data sheets
                if (sheetName.toLowerCase().includes('template')) continue;
                const ws = wb.Sheets[sheetName];
                const records = parseSheet(ws, sheetName, batchName);
                if (records.length > 0) {
                    await CementDailySummary.bulkCreate(records, { validate: false });
                    totalInserted += records.length;
                    sheetResults.push({ sheet: sheetName, count: records.length });
                    allRecords.push(...records);
                }
            }

            await ensureCementRefs();

            // Create real Sales Orders in the system for each bill row
            let orderResult = { created: 0, skipped: 0, customersCreated: 0, errors: [] };
            if (allRecords.length > 0) {
                try {
                    orderResult = await importCementOrders(allRecords, batchName);
                    await regenerateBatchExcelFile(batchName);
                } catch (orderErr) {
                    console.error('Cement order creation error:', orderErr);
                    orderResult.errors.push(orderErr.message);
                }
            }

            const message = [
                `Imported ${totalInserted} records from ${wb.SheetNames.length} sheet(s)`,
                `${orderResult.created} invoice(s) created`,
                orderResult.customersCreated > 0 ? `${orderResult.customersCreated} customer(s) auto-created` : null,
                orderResult.updated > 0 ? `${orderResult.updated} existing invoice(s) updated` : null,
                orderResult.skipped > 0 ? `${orderResult.skipped} duplicate(s) skipped` : null,
                orderResult.ledgerBackfilled > 0 ? `${orderResult.ledgerBackfilled} ledger entry(ies) backfilled` : null,
                orderResult.errors.length > 0 ? `${orderResult.errors.length} error(s) — check server log` : null,
            ].filter(Boolean).join(' · ');

            return res.json({
                success: true,
                data: {
                    total: totalInserted,
                    sheets: sheetResults,
                    batch: batchName,
                    orders: orderResult,
                },
                message,
            });
        } catch (e) {
            console.error('Cement summary import error:', e);
            return res.status(500).json({ success: false, message: e.message || 'Import failed' });
        }
    });
}

async function list(req, res) {
    try {
        await ensureCementRefs();
        const { salesRep, customerName, balanceOnly, importBatch, page = 1, limit = 500 } = req.query;
        const data = await listFromSalesOrders({
            salesRep: salesRep || undefined,
            customerName: customerName || undefined,
            importBatch: importBatch || undefined,
            balanceOnly: balanceOnly === 'true',
            page,
            limit,
        });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Cement summary list error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function getStats(req, res) {
    try {
        await ensureCementRefs();
        const { salesRep, importBatch, balanceOnly, dateFrom, dateTo } = req.query;
        const data = await getStatsFromSalesOrders({
            salesRep: salesRep || undefined,
            importBatch: importBatch || undefined,
            balanceOnly: balanceOnly === 'true',
            dateFrom: dateFrom ? String(dateFrom).trim().slice(0, 10) : undefined,
            dateTo: dateTo ? String(dateTo).trim().slice(0, 10) : undefined,
        });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Cement summary stats error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function exportReport(req, res) {
    try {
        const {
            salesRep,
            customerName,
            customerExact,
            billSearch,
            balanceOnly,
            importBatch,
            minBalance,
            maxBalance,
            orderIds: orderIdsRaw,
            format = 'excel',
            filterDesc,
        } = req.query;

        const orderIds = orderIdsRaw
            ? String(orderIdsRaw)
                  .split(',')
                  .map((id) => Number(id.trim()))
                  .filter((n) => !isNaN(n) && n > 0)
            : undefined;

        const rows = await buildCementOrderWhere({
            salesRep: salesRep || undefined,
            customerName: customerName || undefined,
            customerExact: customerExact || undefined,
            billSearch: billSearch || undefined,
            importBatch: importBatch || undefined,
            balanceOnly: balanceOnly === 'true',
            minBalance: minBalance || undefined,
            maxBalance: maxBalance || undefined,
            orderIds,
        });

        if (!rows.length) {
            return res.status(404).json({ success: false, message: 'No records match the current filters' });
        }

        const date = new Date().toISOString().slice(0, 10);
        const title = `${importBatch || 'LANWA CEMENT'} DAILY OUTSTANDING REPORT`;

        if (format === 'excel') {
            const normalized = importBatch ? normalizeBatchName(importBatch) : null;
            const stored = normalized ? require('../services/cementBatchFileService').readBatchFileIfExists(normalized) : null;
            const buf = stored || buildCementExcel(rows, title, filterDesc);
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader(
                'Content-Disposition',
                `attachment; filename="${normalized || 'cement-outstanding'}-${date}.xlsx"`
            );
            return res.send(buf);
        } else {
            const html = buildCementPrintHtml(rows, title, filterDesc);
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            return res.send(html);
        }
    } catch (e) {
        console.error('Cement summary export error:', e);
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function getBatches(req, res) {
    try {
        const rows = await getBatchesFromSystem();
        return res.json({ success: true, data: rows });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

async function deleteBatch(req, res) {
    try {
        const { batch } = req.params;
        const batchName = normalizeBatchName(decodeURIComponent(batch));
        const deleted = await CementDailySummary.destroy({ where: { importBatch: batchName } });
        const filePath = require('../services/cementBatchFileService').getBatchFilePath(batchName);
        if (require('fs').existsSync(filePath)) {
            require('fs').unlinkSync(filePath);
        }
        return res.json({
            success: true,
            message: deleted > 0
                ? `Removed Excel import file (${deleted} snapshot rows). Invoices remain in the system and the report still shows them.`
                : 'Import file entry removed. Invoices remain in Sales Invoices and on this report.',
        });
    } catch (e) {
        return res.status(500).json({ success: false, message: e.message });
    }
}

// ── Print HTML builder ────────────────────────────────────────────────────────

function buildCementPrintHtml(rows, title, filterDesc) {
    const fmt = (n) => (isNaN(Number(n)) ? '0.00' : Number(n).toLocaleString('en-LK', { minimumFractionDigits: 2 }));
    const generatedAt = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

    // Group by salesRep → customer
    const byRep = {};
    for (const r of rows) {
        const rep = r.sales_rep || r.salesRep || 'ALL';
        if (!byRep[rep]) byRep[rep] = {};
        const cust = r.customer_name || r.customerName;
        if (!byRep[rep][cust]) byRep[rep][cust] = [];
        byRep[rep][cust].push(r);
    }

    let repSections = '';
    let grandBalance = 0;

    for (const [rep, customers] of Object.entries(byRep)) {
        let repBalance = 0;
        let customerRows = '';
        for (const [cust, custRows] of Object.entries(customers)) {
            let custBalance = 0;
            let billRows = '';
            for (const r of custRows) {
                const bal = parseFloat(r.balance) || 0;
                const status = r.payment_status || r.paymentStatus || '—';
                const statusCls =
                    status.includes('Pending') ? 'pending' : status.includes('Returned') ? 'returned' : '';
                custBalance += bal;
                billRows += `<tr>
                    <td>${r.report_date || r.reportDate || '—'}</td>
                    <td>${cust}</td>
                    <td class="mono">${r.bill_no || r.billNo || '—'}</td>
                    <td class="num">${fmt(r.total_qty || r.totalQty)}</td>
                    <td class="num">${fmt(r.bag_price || r.bagPrice)}</td>
                    <td class="num">${fmt(r.total_amount || r.totalAmount)}</td>
                    <td class="num">${fmt(r.received_amount || r.receivedAmount)}</td>
                    <td class="status ${statusCls}">${status}</td>
                    <td class="num bal ${bal > 0 ? 'red' : 'green'}">${fmt(bal)}</td>
                </tr>`;
            }
            // Customer subtotal row
            const custTotal = custRows.reduce((s, r) => ({ qty: s.qty + (parseFloat(r.total_qty || r.totalQty) || 0), amount: s.amount + (parseFloat(r.total_amount || r.totalAmount) || 0), received: s.received + (parseFloat(r.received_amount || r.receivedAmount) || 0) }), { qty: 0, amount: 0, received: 0 });
            billRows += `<tr class="subtotal">
                <td colspan="3">${cust} — Subtotal</td>
                <td class="num">${fmt(custTotal.qty)}</td>
                <td></td>
                <td class="num">${fmt(custTotal.amount)}</td>
                <td class="num">${fmt(custTotal.received)}</td>
                <td></td>
                <td class="num bal ${custBalance > 0 ? 'red' : 'green'}">${fmt(custBalance)}</td>
            </tr>`;
            customerRows += billRows;
            repBalance += custBalance;
        }
        repSections += `
        <div class="rep-section page-break">
            <div class="rep-header">
                <span>${title}</span>
                <span class="rep-name">${rep}</span>
                <span class="rep-bal">Outstanding: ${fmt(repBalance)}</span>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>Date</th><th>Customer</th><th>Bill No</th>
                        <th class="num">Qty</th><th class="num">Bag Price</th>
                        <th class="num">Total Amount</th><th class="num">Received</th>
                        <th>Payment Status</th>
                        <th class="num">Balance</th>
                    </tr>
                </thead>
                <tbody>${customerRows}</tbody>
                <tfoot>
                    <tr class="grand-total">
                        <td colspan="8">TOTAL OUTSTANDING — ${rep}</td>
                        <td class="num">${fmt(repBalance)}</td>
                    </tr>
                </tfoot>
            </table>
        </div>`;
        grandBalance += repBalance;
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${title}</title>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Segoe UI',Arial,sans-serif;font-size:10px;color:#111;background:#f1f5f9;padding:20px}
.page{background:#fff;max-width:1100px;margin:0 auto;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.12);overflow:hidden}
.header{background:linear-gradient(135deg,#0f172a,#1e3a5f);color:#fff;padding:18px 24px;display:flex;justify-content:space-between;align-items:flex-start}
.header-title{font-size:18px;font-weight:800}.header-meta{font-size:9px;color:#94a3b8;margin-top:2px}
.grand-summary{display:flex;background:#f8fafc;border-bottom:1px solid #e2e8f0;padding:12px 24px;gap:40px;align-items:center}
.gs-item .label{font-size:8px;text-transform:uppercase;font-weight:700;color:#6b7280}.gs-item .val{font-size:18px;font-weight:800;color:#111}
.gs-item .val.red{color:#dc2626}
.body{padding:20px}
.rep-section{margin-bottom:32px}
.rep-header{display:flex;justify-content:space-between;align-items:center;background:#1e40af;color:#fff;padding:8px 14px;border-radius:8px 8px 0 0;font-size:10px;font-weight:700}
.rep-name{font-size:12px;font-weight:800}.rep-bal{color:#bfdbfe}
table{width:100%;border-collapse:collapse;font-size:9.5px}
th{padding:6px 8px;text-align:left;background:#f1f5f9;border-bottom:2px solid #e2e8f0;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:#6b7280}
td{padding:5px 8px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
tr:hover td{background:#f8fafc}
.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.mono{font-family:monospace;font-weight:600;color:#374151}
.bal{font-weight:700}.red{color:#dc2626}.green{color:#16a34a}
.status{font-size:8.5px;font-weight:700;white-space:nowrap}
.status.pending{color:#7c3aed}.status.returned{color:#dc2626}
.subtotal td{background:#f0f9ff!important;font-weight:700;color:#1e40af;font-size:9px;border-bottom:2px solid #bfdbfe}
.grand-total td{background:#0f172a!important;color:#fff!important;font-weight:800;font-size:10px;padding:8px}
tfoot .grand-total .num{text-align:right}
.no-print{max-width:1100px;margin:0 auto 16px;display:flex;justify-content:flex-end;gap:8px}
.btn{padding:8px 20px;border:none;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer}
.btn-print{background:linear-gradient(135deg,#0f172a,#1e3a5f);color:#fff}
.btn-close{background:#f1f5f9;color:#64748b;border:1px solid #e2e8f0}
@media print{body{background:none;padding:0}.page{box-shadow:none;border-radius:0;max-width:100%}.no-print{display:none!important}.page-break{page-break-before:auto}}
@page{size:A4 landscape;margin:8mm}
</style>
</head>
<body>
<div class="no-print">
  <button class="btn btn-print" onclick="window.print()">🖨️ Print / Save as PDF</button>
  <button class="btn btn-close" onclick="window.close()">✕ Close</button>
</div>
<div class="page">
  <div class="header">
    <div><div class="header-title">${title}</div><div class="header-meta">${filterDesc || 'All Records'} · Generated: ${generatedAt}</div></div>
    <div class="header-meta" style="text-align:right">Total Outstanding<br><span style="font-size:18px;font-weight:800;color:#fbbf24">${fmt(grandBalance)}</span></div>
  </div>
  <div class="body">${repSections}</div>
  <div style="padding:12px 24px;font-size:8px;color:#9ca3af;text-align:center;border-top:1px solid #f1f5f9">
    ${COMPANY.name} · ${COMPANY.tagline} · Cement Outstanding · Generated ${generatedAt} · ${rows.length} bill records
  </div>
</div>
<script>setTimeout(()=>window.print(),400);</script>
</body>
</html>`;
}

module.exports = { importExcel, list, getStats, exportReport, getBatches, deleteBatch };

