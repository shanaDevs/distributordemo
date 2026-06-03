// When CHROME_EXECUTABLE_PATH is set (e.g. in Docker), use system Chromium for PDFs
const chromeOptions = process.env.CHROME_EXECUTABLE_PATH
    ? {
          launchOptions: {
              executablePath: process.env.CHROME_EXECUTABLE_PATH,
              args: [
                  '--no-sandbox',
                  '--disable-dev-shm-usage',
                  '--disable-gpu',
                  '--disable-software-rasterizer',
                  '--no-zygote',
                  '--single-process',
              ],
          },
      }
    : {};

const { buildXlsx } = require('./xlsxWriter');
const COMPANY = require('../config/company');
const { sortLedgerForStatement, computeLedgerClosingBalance } = require('./financialLedgerService');

const jsreport = require('@jsreport/jsreport-core')({
    reportTimeout: 300000, // 5 minutes
    trustUserCode: true,
    chrome: {
        timeout: 120000,
        strategy: 'chrome-pool',
        launchOptions: {
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--font-render-hinting=none'
            ],
            ...chromeOptions.launchOptions
        }
    },
});
const Handlebars = require('@jsreport/jsreport-handlebars');
const ChromePdf = require('@jsreport/jsreport-chrome-pdf');

let jsreportInitialized = false;

async function ensureJsReport() {
    if (jsreportInitialized) return;
    jsreport.use(Handlebars());
    jsreport.use(ChromePdf());
    await jsreport.init();
    jsreportInitialized = true;
}

function escDocHtml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** Shared print styles — neutral slate + warm accent (not app primary purple) */
function getPrintDocumentStyles() {
    return `
    :root {
      --ink: #0f172a;
      --muted: #64748b;
      --border: #e2e8f0;
      --surface: #f8fafc;
      --accent: #c2410c;
      --accent-soft: #fff7ed;
      --success: #059669;
      --success-soft: #ecfdf5;
      --danger: #dc2626;
      --danger-soft: #fef2f2;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif;
      font-size: 11px;
      color: var(--ink);
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc { max-width: 820px; margin: 0 auto; background: #fff; }
    .brand-bar {
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #334155 100%);
      color: #fff;
      padding: 22px 28px;
      border-radius: 12px 12px 0 0;
      position: relative;
      overflow: hidden;
    }
    .brand-bar::after {
      content: '';
      position: absolute;
      bottom: 0; left: 0; right: 0;
      height: 3px;
      background: linear-gradient(90deg, #f59e0b, #ea580c, #f59e0b);
    }
    .brand-name { font-size: 20px; font-weight: 800; letter-spacing: 0.02em; text-transform: uppercase; }
    .brand-tag { font-size: 11px; font-weight: 600; color: #fcd34d; margin-top: 4px; letter-spacing: 0.2em; text-transform: uppercase; }
    .brand-meta { font-size: 9px; color: #cbd5e1; margin-top: 8px; line-height: 1.5; }
    .doc-body { padding: 24px 28px 28px; }
    .doc-title-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }
    .doc-title { font-size: 22px; font-weight: 800; color: var(--ink); letter-spacing: -0.02em; }
    .doc-subtitle { font-size: 10px; color: var(--muted); margin-top: 4px; }
    .badge {
      display: inline-block;
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .badge-invoice { background: var(--accent-soft); color: var(--accent); border: 1px solid #fed7aa; }
    .badge-receipt { background: var(--success-soft); color: var(--success); border: 1px solid #bbf7d0; }
    .badge-ref { font-family: ui-monospace, monospace; font-size: 12px; background: var(--surface); border: 1px solid var(--border); color: var(--ink); padding: 8px 14px; border-radius: 8px; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 22px; }
    .meta-card {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
      background: var(--surface);
    }
    .meta-label {
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: var(--muted);
      margin-bottom: 8px;
    }
    .info-row { display: flex; gap: 8px; font-size: 10px; margin-bottom: 4px; }
    .info-row dt { color: var(--muted); min-width: 72px; font-weight: 500; }
    .info-row dd { font-weight: 600; color: var(--ink); }
    .customer-name { font-size: 15px; font-weight: 800; color: var(--ink); margin-bottom: 4px; }
    table.data {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
      margin-top: 4px;
    }
    table.data thead th {
      background: #1e293b;
      color: #f8fafc;
      text-align: left;
      padding: 10px 12px;
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    table.data tbody td {
      padding: 10px 12px;
      border-bottom: 1px solid var(--border);
      font-size: 11px;
      vertical-align: top;
    }
    table.data tbody tr:nth-child(even) td { background: #fafbfc; }
    table.data tbody tr:last-child td { border-bottom: none; }
    table.data .num { text-align: right; font-variant-numeric: tabular-nums; }
    table.data tfoot td {
      background: var(--surface);
      font-weight: 800;
      border-top: 2px solid var(--ink);
      padding: 12px;
      font-size: 12px;
    }
    .amount-hero {
      background: linear-gradient(135deg, var(--accent-soft) 0%, #fff 100%);
      border: 1px solid #fed7aa;
      border-radius: 12px;
      padding: 18px 20px;
      margin: 18px 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .amount-hero .lbl { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted); }
    .amount-hero .val { font-size: 26px; font-weight: 800; color: var(--accent); font-variant-numeric: tabular-nums; }
    .words-box {
      border-left: 4px solid var(--accent);
      padding: 12px 16px;
      background: var(--surface);
      border-radius: 0 8px 8px 0;
      margin-bottom: 20px;
      font-size: 11px;
    }
    .words-box strong { color: var(--ink); }
    .section-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 22px 0 10px;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: var(--ink);
    }
    .section-head::before {
      content: '';
      width: 4px;
      height: 14px;
      background: var(--accent);
      border-radius: 2px;
    }
    .section-head.success::before { background: var(--success); }
    .section-head.warn::before { background: #d97706; }
    .pill-paid { color: var(--success); font-weight: 700; }
    .pill-due { color: var(--danger); font-weight: 700; }
    .settled-banner {
      margin-top: 18px;
      padding: 14px;
      text-align: center;
      border: 1px dashed var(--border);
      border-radius: 10px;
      color: var(--muted);
      font-size: 10px;
      background: var(--surface);
    }
    .sig-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      margin-top: 36px;
      padding-top: 20px;
      border-top: 1px solid var(--border);
    }
    .sig-box { text-align: center; }
    .sig-line {
      border-top: 1px solid #94a3b8;
      margin-top: 40px;
      padding-top: 8px;
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
    }
    .sig-name { font-size: 11px; font-weight: 700; margin-bottom: 4px; min-height: 16px; }
    .doc-footer {
      margin-top: 28px;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      text-align: center;
      font-size: 9px;
      color: var(--muted);
    }
    @media print {
      body { background: #fff; }
      .doc { max-width: 100%; box-shadow: none; }
      .brand-bar { border-radius: 0; }
    }
  `;
}

/**
 * Invoice HTML template for JSReport (Handlebars).
 * Data: order (SalesOrder with warehouse, customer, route, lines with product).
 */
const INVOICE_TEMPLATE = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    @page { margin: 10mm; }
    ${getPrintDocumentStyles()}
    .screen-wrap { background: #f1f5f9; padding: 16px; }
    @media print { .screen-wrap { background: #fff; padding: 0; } }
  </style>
</head>
<body>
  <div class="screen-wrap"><div class="doc">
    <div class="brand-bar">
      <div class="brand-name">${COMPANY.name}</div>
      <div class="brand-tag">${COMPANY.tagline}</div>
      <div class="brand-meta">${COMPANY.addressHtml}</div>
    </div>
    <div class="doc-body">
      <div class="doc-title-row">
        <div>
          <div class="doc-title">Sales Invoice</div>
          <div class="doc-subtitle">Tax invoice / delivery note</div>
        </div>
        <div style="text-align:right">
          <span class="badge badge-invoice">Invoice</span>
          <div class="badge-ref" style="margin-top:8px">#{{order.invoiceNo}}</div>
        </div>
      </div>

      <div class="meta-grid">
        <div class="meta-card">
          <div class="meta-label">Order details</div>
          <dl>
            <div class="info-row"><dt>Date</dt><dd>{{order.createdAtFormatted}}</dd></div>
            <div class="info-row"><dt>Warehouse</dt><dd>{{order.warehouse.name}}</dd></div>
            {{#if order.doNumber}}<div class="info-row"><dt>DO No</dt><dd>{{order.doNumber}}</dd></div>{{/if}}
            <div class="info-row"><dt>Payment</dt><dd>{{order.paymentType}}</dd></div>
            {{#if order.chequeNumber}}<div class="info-row"><dt>Cheque</dt><dd>{{order.chequeNumber}}</dd></div>{{/if}}
            {{#if order.chequeDateFormatted}}<div class="info-row"><dt>Chq date</dt><dd>{{order.chequeDateFormatted}}</dd></div>{{/if}}
            {{#if order.bank}}<div class="info-row"><dt>Bank</dt><dd>{{order.bank}}</dd></div>{{/if}}
          </dl>
        </div>
        <div class="meta-card">
          <div class="meta-label">Bill to</div>
          <div class="customer-name">{{order.customer.name}}</div>
          {{#if order.customer.address}}<p style="font-size:10px;color:var(--muted)">{{order.customer.address}}</p>{{/if}}
          {{#if order.customer.mobile}}<p style="font-size:10px;color:var(--muted);margin-top:4px">Tel: {{order.customer.mobile}}</p>{{/if}}
        </div>
      </div>

      <div class="section-head">Line items</div>
      <table class="data">
        <thead>
          <tr>
            <th style="width:32px">#</th>
            <th>Product</th>
            <th class="num" style="width:56px">Qty</th>
            <th class="num" style="width:100px">Unit</th>
            <th class="num" style="width:110px">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#each order.lines}}
          <tr>
            <td>{{this.index}}</td>
            <td><strong>{{this.product.name}}</strong><br><span style="font-size:9px;color:var(--muted)">{{this.product.code}}</span></td>
            <td class="num">{{this.quantity}}</td>
            <td class="num">LKR {{this.unitPriceFormatted}}</td>
            <td class="num"><strong>LKR {{this.lineTotalFormatted}}</strong></td>
          </tr>
          {{/each}}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="4" class="num">Invoice total</td>
            <td class="num">LKR {{order.totalAmountFormatted}}</td>
          </tr>
        </tfoot>
      </table>

      {{#if order.hasPayments}}
      <div class="section-head success">Payments received</div>
      <table class="data">
        <thead>
          <tr><th>Date</th><th>Method</th><th class="num">Amount</th></tr>
        </thead>
        <tbody>
          {{#each order.payments}}
          <tr>
            <td>{{this.dateFormatted}}</td>
            <td><strong>{{this.paymentTypeLabel}}</strong>{{#if this.hasDetails}}<br><span style="font-size:9px;color:var(--muted)">{{this.detailsFormatted}}</span>{{/if}}</td>
            <td class="num {{#if this.isNegative}}pill-due{{else}}pill-paid{{/if}}">{{#if this.isNegative}}−{{/if}}LKR {{this.amountFormatted}}</td>
          </tr>
          {{/each}}
          <tr>
            <td colspan="2" class="num" style="font-weight:700">Paid on this invoice</td>
            <td class="num pill-paid">LKR {{order.paidAmountFormatted}}</td>
          </tr>
          <tr>
            <td colspan="2" class="num" style="font-weight:700">Balance due</td>
            <td class="num pill-due">LKR {{order.balanceDueFormatted}}</td>
          </tr>
        </tbody>
      </table>
      {{/if}}

      {{#if outstanding.count}}
      <div class="section-head warn">Account outstanding ({{outstanding.count}})</div>
      <table class="data">
        <thead>
          <tr><th>Invoice</th><th>Date</th><th class="num">Total</th><th class="num">Due</th></tr>
        </thead>
        <tbody>
          {{#each outstanding.items}}
          <tr>
            <td>{{this.invoiceNo}}</td>
            <td>{{this.date}}</td>
            <td class="num">LKR {{this.totalFormatted}}</td>
            <td class="num pill-due">LKR {{this.balanceFormatted}}</td>
          </tr>
          {{/each}}
          <tr>
            <td colspan="3" class="num" style="font-weight:800">Total outstanding</td>
            <td class="num pill-due">LKR {{outstanding.totalFormatted}}</td>
          </tr>
        </tbody>
      </table>
      {{else}}
      <div class="settled-banner">Customer account is fully settled — no outstanding balance.</div>
      {{/if}}

      <div class="doc-footer">
        <p>Thank you for your business — ${COMPANY.name}</p>
        <p style="margin-top:4px">Printed {{nowFormatted}} · Computer-generated document</p>
      </div>
    </div>
  </div></div>
</body>
</html>
`;


function formatDate(d) {
    if (!d) return '—';
    const date = typeof d === 'string' ? new Date(d) : d;
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatPaymentTypeLabel(type) {
    const labels = {
        CASH: 'Cash',
        BANK: 'Bank Transfer',
        ONLINE: 'Online',
        CHEQUE: 'Cheque',
        CHEQUE_RETURN: 'Cheque Return',
        MIXED: 'Mixed',
        PARTIAL: 'Partial',
        CREDIT: 'Credit',
    };
    return labels[type] || type || '—';
}

function formatPaymentDetails(payment) {
    const parts = [];
    if (payment.paymentType === 'CHEQUE' || payment.paymentType === 'CHEQUE_RETURN') {
        if (payment.bank) parts.push(payment.bank);
        if (payment.chequeNumber) parts.push(`Chq #${payment.chequeNumber}`);
        if (payment.chequeDate) parts.push(formatDate(payment.chequeDate));
    } else if (payment.paymentType === 'BANK' && payment.bank) {
        parts.push(payment.bank);
    } else if (payment.paymentType === 'ONLINE' && payment.bank) {
        parts.push(payment.bank);
    }
    if (payment.notes && !parts.length) parts.push(payment.notes);
    return parts.length ? parts.join(' • ') : '—';
}

function processOrderPayments(payments = []) {
    return payments
        .filter((p) => Number(p.amount) !== 0)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        .map((p, idx) => {
            const amount = Number(p.amount);
            return {
                index: idx + 1,
                paymentType: p.paymentType || '—',
                paymentTypeLabel: formatPaymentTypeLabel(p.paymentType),
                amount,
                amountFormatted: formatMoney(Math.abs(amount)),
                isNegative: amount < 0,
                chequeNumber: p.chequeNumber || null,
                chequeDateFormatted: formatDate(p.chequeDate),
                bank: p.bank || null,
                status: p.status || null,
                notes: p.notes || null,
                dateFormatted: formatDate(p.createdAt),
                detailsFormatted: formatPaymentDetails(p),
                hasDetails: formatPaymentDetails(p) !== '—',
            };
        });
}

function formatMoney(n) {
    const num = Number(n);
    if (Number.isNaN(num)) return '0.00';
    return num.toFixed(2);
}

/** Formatted currency for printed documents */
function formatCurrency(n) {
    const num = Number(n);
    if (Number.isNaN(num)) return 'LKR 0.00';
    return `LKR ${num.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function numberToWords(amount) {
    const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const scales = ['', 'Thousand', 'Million', 'Billion'];

    function convertGroup(n) {
        let res = '';
        if (n >= 100) {
            res += units[Math.floor(n / 100)] + ' Hundred ';
            n %= 100;
        }
        if (n >= 20) {
            res += tens[Math.floor(n / 10)] + ' ';
            n %= 10;
        }
        if (n > 0) {
            res += units[n] + ' ';
        }
        return res;
    }

    let num = Math.floor(amount);
    if (num === 0) return 'Zero';

    let words = '';
    let scaleIdx = 0;

    while (num > 0) {
        let group = num % 1000;
        if (group > 0) {
            words = convertGroup(group) + scales[scaleIdx] + ' ' + words;
        }
        num = Math.floor(num / 1000);
        scaleIdx++;
    }

    return words.trim();
}


/**
 * Build template data from order (from salesOrderService.getSalesOrderById).
 * Computes totalAmount, preformats dates/numbers so template needs no helpers.
 * @param {object} order - The current order
 * @param {object[]} outstandingOrders - All confirmed orders for the customer
 */
function buildTemplateData(order, outstandingOrders = []) {
    const plain = order.get ? order.get({ plain: true }) : order;
    const lines = plain.lines || [];
    let totalAmount = 0;
    const linesWithTotals = lines.map((l, idx) => {
        const qty = Number(l.quantity);
        const price = Number(l.unitPrice || 0);
        const lineTotal = qty * price;
        totalAmount += lineTotal;
        return {
            index: idx + 1,
            product: l.product || { name: '—', code: '—' },
            quantity: qty,
            unitPrice: price,
            unitPriceFormatted: formatMoney(price),
            lineTotalFormatted: formatMoney(lineTotal),
        };
    });

    // Process outstanding balance
    const OUTSTANDING_STATUSES = ['CREDIT', 'PARTIAL'];
    const processedOutstanding = outstandingOrders
        .filter(o => o.status === 'CONFIRMED' && (OUTSTANDING_STATUSES.includes(o.paymentType) || o.chequeStatus === 'RETURNED' || o.chequeStatus === 'PENDING'))
        .map(o => {
            const lines = o.lines || [];
            const t = lines.reduce((s, l) => s + Number(l.quantity) * Number(l.unitPrice || 0), 0);
            const p = Number(o.paidAmount || 0);
            let bal = Number(o.creditAmount ?? (t - p));
            if (o.chequeStatus === 'PENDING' || o.chequeStatus === 'RETURNED') {
                bal = t;
            }
            return {
                invoiceNo: o.invoiceNo,
                date: formatDate(o.createdAt),
                total: t,
                balance: bal,
                totalFormatted: formatMoney(t),
                balanceFormatted: formatMoney(bal)
            };
        })
        .filter(o => o.balance > 0)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const totalOutstanding = processedOutstanding.reduce((s, r) => s + r.balance, 0);
    const payments = processOrderPayments(plain.payments || []);
    const paidAmount = Number(plain.paidAmount || 0);
    const balanceDue = Math.max(0, totalAmount - paidAmount);

    return {
        order: {
            invoiceNo: plain.invoiceNo,
            doNumber: plain.doNumber || null,
            createdAt: plain.createdAt,
            createdAtFormatted: formatDate(plain.createdAt),
            totalAmount,
            totalAmountFormatted: formatMoney(totalAmount),
            paidAmount,
            paidAmountFormatted: formatMoney(paidAmount),
            balanceDue,
            balanceDueFormatted: formatMoney(balanceDue),
            warehouse: plain.warehouse || { name: '—', code: '' },
            customer: plain.customer || null,
            paymentType: plain.paymentType || 'N/A',
            chequeNumber: plain.chequeNumber,
            chequeDate: plain.chequeDate,
            chequeDateFormatted: formatDate(plain.chequeDate),
            bank: plain.bank,
            chequeStatus: plain.chequeStatus,
            lines: linesWithTotals,
            payments,
            hasPayments: payments.length > 0,
        },
        outstanding: {
            items: processedOutstanding,
            total: totalOutstanding,
            totalFormatted: formatMoney(totalOutstanding),
            count: processedOutstanding.length
        },
        now: new Date(),
        nowFormatted: formatDate(new Date()),
    };
}


/**
 * Build invoice as pure HTML string — no Puppeteer, instant response.
 * Used for the in-app preview iframe (srcdoc).
 */
function buildInvoiceHtml(order, outstandingOrders = []) {
    const data = buildTemplateData(order, outstandingOrders);
    const { order: o, outstanding: os, nowFormatted } = data;

    const lineRows = o.lines.map(l => `
        <tr>
          <td>${l.index}</td>
          <td><strong>${escDocHtml(l.product.name)}</strong><br><span style="font-size:9px;color:var(--muted)">${escDocHtml(l.product.code)}</span></td>
          <td class="num">${l.quantity}</td>
          <td class="num">LKR ${l.unitPriceFormatted}</td>
          <td class="num"><strong>LKR ${l.lineTotalFormatted}</strong></td>
        </tr>`).join('');

    const outstandingRows = os.items.map(i => `
        <tr>
          <td>${escDocHtml(i.invoiceNo)}</td>
          <td>${escDocHtml(i.date)}</td>
          <td class="num">LKR ${i.totalFormatted}</td>
          <td class="num pill-due">LKR ${i.balanceFormatted}</td>
        </tr>`).join('');

    const paymentRows = o.payments.map(p => `
        <tr>
          <td>${escDocHtml(p.dateFormatted)}</td>
          <td><strong>${escDocHtml(p.paymentTypeLabel)}</strong>${p.detailsFormatted !== '—' ? `<br><span style="font-size:9px;color:var(--muted)">${escDocHtml(p.detailsFormatted)}</span>` : ''}</td>
          <td class="num ${p.isNegative ? 'pill-due' : 'pill-paid'}">${p.isNegative ? '−' : ''}LKR ${p.amountFormatted}</td>
        </tr>`).join('');

    const customerName = escDocHtml(o.customer?.name || 'Walk-in Customer');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Invoice ${escDocHtml(o.invoiceNo)}</title>
  <style>
    ${getPrintDocumentStyles()}
    .screen-wrap { background: #f1f5f9; padding: 20px; min-height: 100vh; }
    @media print { .screen-wrap { background: #fff; padding: 0; } }
  </style>
</head>
<body>
  <div class="screen-wrap"><div class="doc" style="box-shadow:0 4px 24px rgba(15,23,42,0.08);border-radius:12px;overflow:hidden">
    <div class="brand-bar">
      <div class="brand-name">${escDocHtml(COMPANY.name)}</div>
      <div class="brand-tag">${escDocHtml(COMPANY.tagline)}</div>
      <div class="brand-meta">${COMPANY.addressHtml}</div>
    </div>
    <div class="doc-body">
      <div class="doc-title-row">
        <div>
          <div class="doc-title">Sales Invoice</div>
          <div class="doc-subtitle">Tax invoice / delivery note</div>
        </div>
        <div style="text-align:right">
          <span class="badge badge-invoice">Invoice</span>
          <div class="badge-ref" style="margin-top:8px">#${escDocHtml(o.invoiceNo)}</div>
        </div>
      </div>

      <div class="meta-grid">
        <div class="meta-card">
          <div class="meta-label">Order details</div>
          <dl>
            <div class="info-row"><dt>Date</dt><dd>${escDocHtml(o.createdAtFormatted)}</dd></div>
            <div class="info-row"><dt>Warehouse</dt><dd>${escDocHtml(o.warehouse.name)}</dd></div>
            ${o.doNumber ? `<div class="info-row"><dt>DO No</dt><dd>${escDocHtml(o.doNumber)}</dd></div>` : ''}
            <div class="info-row"><dt>Payment</dt><dd>${escDocHtml(o.paymentType)}</dd></div>
            ${o.chequeNumber ? `<div class="info-row"><dt>Cheque</dt><dd>${escDocHtml(o.chequeNumber)}</dd></div>` : ''}
            ${o.chequeDateFormatted ? `<div class="info-row"><dt>Chq date</dt><dd>${escDocHtml(o.chequeDateFormatted)}</dd></div>` : ''}
            ${o.bank ? `<div class="info-row"><dt>Bank</dt><dd>${escDocHtml(o.bank)}</dd></div>` : ''}
            ${o.route ? `<div class="info-row"><dt>Route</dt><dd>${escDocHtml(o.route.name)}</dd></div>` : ''}
          </dl>
        </div>
        <div class="meta-card">
          <div class="meta-label">Bill to</div>
          <div class="customer-name">${customerName}</div>
          ${o.customer?.address ? `<p style="font-size:10px;color:var(--muted)">${escDocHtml(o.customer.address)}</p>` : ''}
          ${o.customer?.mobile ? `<p style="font-size:10px;color:var(--muted);margin-top:4px">Tel: ${escDocHtml(o.customer.mobile)}</p>` : ''}
        </div>
      </div>

      <div class="section-head">Line items</div>
      <table class="data">
        <thead>
          <tr>
            <th style="width:32px">#</th>
            <th>Product</th>
            <th class="num" style="width:56px">Qty</th>
            <th class="num" style="width:100px">Unit</th>
            <th class="num" style="width:110px">Amount</th>
          </tr>
        </thead>
        <tbody>${lineRows}</tbody>
        <tfoot>
          <tr>
            <td colspan="4" class="num">Invoice total</td>
            <td class="num">LKR ${o.totalAmountFormatted}</td>
          </tr>
        </tfoot>
      </table>

      ${o.hasPayments ? `
      <div class="section-head success">Payments received</div>
      <table class="data">
        <thead><tr><th>Date</th><th>Method</th><th class="num">Amount</th></tr></thead>
        <tbody>
          ${paymentRows}
          <tr>
            <td colspan="2" class="num" style="font-weight:700">Paid on this invoice</td>
            <td class="num pill-paid">LKR ${o.paidAmountFormatted}</td>
          </tr>
          <tr>
            <td colspan="2" class="num" style="font-weight:700">Balance due</td>
            <td class="num ${o.balanceDue > 0 ? 'pill-due' : 'pill-paid'}">LKR ${o.balanceDueFormatted}</td>
          </tr>
        </tbody>
      </table>
      ` : ''}

      ${os.count ? `
      <div class="section-head warn">Account outstanding (${os.count})</div>
      <table class="data">
        <thead><tr><th>Invoice</th><th>Date</th><th class="num">Total</th><th class="num">Due</th></tr></thead>
        <tbody>
          ${outstandingRows}
          <tr>
            <td colspan="3" class="num" style="font-weight:800">Total outstanding</td>
            <td class="num pill-due">LKR ${os.totalFormatted}</td>
          </tr>
        </tbody>
      </table>
      ` : `<div class="settled-banner">Account is fully settled — no outstanding balance.</div>`}

      <div class="doc-footer">
        <p>Thank you for your business — ${escDocHtml(COMPANY.name)}</p>
        <p style="margin-top:4px">Generated ${escDocHtml(nowFormatted)} · Computer-generated document</p>
      </div>
    </div>
  </div></div>
</body>
</html>`;
}



/**
 * Render Payment Receipt as HTML string.
 */
function buildPaymentReceiptHtml(payment, order, customer) {
    const amount = Number(payment.amount);
    const receipt = {
        id: String(payment.id).padStart(4, '0'),
        date: formatDate(payment.createdAt),
        customerName: customer?.name || 'Walk-in Customer',
        amountWords: numberToWords(amount),
        amountFormatted: formatMoney(amount),
        amountDisplay: formatCurrency(amount),
        billNo: order?.invoiceNo || 'N/A',
        bank: payment.bank || '—',
        chequeNo: payment.chequeNumber || '—',
        dueDate: payment.chequeDate ? formatDate(payment.chequeDate) : '—',
        paymentType: formatPaymentTypeLabel(payment.paymentType),
        collectorName: payment.collectorName || '—',
    };

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Receipt ${escDocHtml(receipt.id)} — ${escDocHtml(COMPANY.name)}</title>
  <style>
    ${getPrintDocumentStyles()}
    .screen-wrap { background: #f1f5f9; padding: 20px; min-height: 100vh; }
    @media print { .screen-wrap { background: #fff; padding: 0; } .no-print { display: none; } }
    .no-print { text-align: right; margin-bottom: 12px; max-width: 820px; margin-left: auto; margin-right: auto; }
    .no-print button {
      padding: 8px 16px; border-radius: 8px; border: 1px solid var(--border);
      background: #fff; font-weight: 600; cursor: pointer; font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="no-print"><button onclick="window.print()">Print / Save PDF</button></div>
  <div class="screen-wrap">
    <div class="doc" style="box-shadow:0 4px 24px rgba(15,23,42,0.08);border-radius:12px;overflow:hidden">
      <div class="brand-bar">
        <div class="brand-name">${escDocHtml(COMPANY.name)}</div>
        <div class="brand-tag">${escDocHtml(COMPANY.tagline)}</div>
        <div class="brand-meta">${COMPANY.addressHtml}</div>
      </div>
      <div class="doc-body">
        <div class="doc-title-row">
          <div>
            <div class="doc-title">Official Receipt</div>
            <div class="doc-subtitle">Payment acknowledgement</div>
          </div>
          <div style="text-align:right">
            <span class="badge badge-receipt">Paid</span>
            <div class="badge-ref" style="margin-top:8px">RCP-${escDocHtml(receipt.id)}</div>
          </div>
        </div>

        <div class="doc-title-row" style="margin-bottom:12px">
          <div class="info-row"><dt>Date</dt><dd>${escDocHtml(receipt.date)}</dd></div>
          <div class="info-row"><dt>Method</dt><dd>${escDocHtml(receipt.paymentType)}</dd></div>
        </div>

        <div class="amount-hero">
          <div>
            <div class="lbl">Amount received</div>
            <div style="font-size:11px;color:var(--muted);margin-top:4px">Invoice ${escDocHtml(receipt.billNo)}</div>
          </div>
          <div class="val">${escDocHtml(receipt.amountDisplay)}</div>
        </div>

        <div class="words-box">
          Received with thanks from <strong>${escDocHtml(receipt.customerName)}</strong><br>
          The sum of <strong>${escDocHtml(receipt.amountWords)}</strong> only.
        </div>

        <div class="section-head">Payment details</div>
        <table class="data">
          <thead>
            <tr>
              <th>Date</th>
              <th>Bill No.</th>
              <th>Bank</th>
              <th>Cheque No.</th>
              <th>Due date</th>
              <th class="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>${escDocHtml(receipt.date)}</td>
              <td><strong>${escDocHtml(receipt.billNo)}</strong></td>
              <td>${escDocHtml(receipt.bank)}</td>
              <td>${escDocHtml(receipt.chequeNo)}</td>
              <td>${escDocHtml(receipt.dueDate)}</td>
              <td class="num pill-paid">${escDocHtml(receipt.amountDisplay)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td colspan="5" class="num">Total paid</td>
              <td class="num">${escDocHtml(receipt.amountDisplay)}</td>
            </tr>
          </tfoot>
        </table>

        <div class="sig-row">
          <div class="sig-box">
            <div class="sig-line">Customer signature</div>
          </div>
          <div class="sig-box">
            <div class="sig-name">${escDocHtml(receipt.collectorName)}</div>
            <div class="sig-line">Collector</div>
          </div>
          <div class="sig-box">
            <div class="sig-line">Authorized signature</div>
          </div>
        </div>

        <div class="doc-footer">
          <p>This is a computer-generated receipt — ${escDocHtml(COMPANY.name)}</p>
          <p style="margin-top:4px">${escDocHtml(COMPANY.address)} · ${escDocHtml(COMPANY.phones)}</p>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * @param {object} order - SalesOrder with warehouse, customer, route, lines (with product)
 * @returns {Promise<Buffer>} PDF buffer
 */
async function renderInvoicePdf(order, outstandingOrders = []) {
    await ensureJsReport();
    const data = buildTemplateData(order, outstandingOrders);
    const result = await jsreport.render({
        template: {
            content: INVOICE_TEMPLATE,
            engine: 'handlebars',
            recipe: 'chrome-pdf',
            chrome: { marginTop: '10mm', marginBottom: '10mm', marginLeft: '10mm', marginRight: '10mm' },
        },
        data,
    });
    return result.content;
}

const LOADING_SUMMARY_TEMPLATE = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 12px; color: #1a1a1a; margin: 0; padding: 24px; }

    .doc-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 18px; padding-bottom: 14px; border-bottom: 2px solid #222; }
    .doc-title { font-size: 20px; font-weight: 700; }
    .code-badge { font-size: 13px; font-weight: 700; color: #1d6f42; background: #e8f5e9; padding: 4px 12px; border-radius: 6px; border: 1px solid #a5d6a7; }
    .doc-meta { font-size: 11px; color: #666; margin-bottom: 14px; }

    .invoices-section { background: #f8f9ff; border: 1px solid #dde3f5; border-radius: 6px; padding: 10px 14px; margin-bottom: 20px; }
    .invoices-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #888; font-weight: 600; margin-bottom: 8px; }
    .invoice-chips { display: flex; flex-wrap: wrap; gap: 5px; }
    .inv-chip { font-size: 10px; font-family: monospace; font-weight: 700; background: #fff; border: 1px solid #9fa8da; color: #3949ab; padding: 2px 8px; border-radius: 4px; }

    .table-wrap { border: 1px solid #dde; border-radius: 6px; overflow: hidden; }
    table { width: 100%; border-collapse: collapse; }
    thead th { text-align: left; padding: 9px 10px; background: #fafafa; border-bottom: 2px solid #dde; font-size: 10px; text-transform: uppercase; color: #555; letter-spacing: 0.04em; }
    td { padding: 9px 10px; border-bottom: 1px solid #eef; font-size: 12px; }
    tbody tr:last-child td { border-bottom: none; }
    .num { text-align: right; }
    .total-row td { font-weight: 700; background: #f5f5f5; border-top: 2px solid #333; padding: 11px 10px; }

    .footer { margin-top: 28px; padding-top: 14px; border-top: 1px solid #eee; font-size: 10px; color: #999; text-align: center; }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="doc-title">Loading Summary</div>
    {{#if loadingCode}}<div class="code-badge">{{loadingCode}}</div>{{/if}}
  </div>

  <div class="doc-meta">Generated {{nowFormatted}} &nbsp;·&nbsp; {{invoiceCount}} invoice{{#if multipleInvoices}}s{{/if}} &nbsp;·&nbsp; {{productCount}} product{{#if multipleProducts}}s{{/if}}</div>

  <div class="invoices-section">
    <div class="invoices-label">Included Invoices</div>
    <div class="invoice-chips">
      {{#each invoiceNos}}<span class="inv-chip">{{this}}</span>{{/each}}
    </div>
  </div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th width="6%">#</th>
          <th width="16%">Code</th>
          <th width="58%">Product Name</th>
          <th width="20%" class="num">Total Qty</th>
        </tr>
      </thead>
      <tbody>
        {{#each items}}
        <tr>
          <td>{{this.index}}</td>
          <td><span style="font-family:monospace;font-weight:600">{{this.productCode}}</span></td>
          <td>{{this.productName}}</td>
          <td class="num">{{this.totalQty}}</td>
        </tr>
        {{/each}}
      </tbody>
      <tfoot>
        <tr class="total-row">
          <td colspan="3" class="num">Grand Total</td>
          <td class="num">{{grandTotal}}</td>
        </tr>
      </tfoot>
    </table>
  </div>

  <div class="footer">Loading Summary{{#if loadingCode}} — {{loadingCode}}{{/if}} — {{nowFormatted}}</div>
</body>
</html>
`;

/**
 * Build template data for the loading summary PDF.
 * @param {object[]} orders - Array of plain order objects (from salesOrderService.getSalesOrdersByIds)
 * @param {string|null} loadingCode
 */
function buildLoadingSummaryData(orders, loadingCode) {
    const map = new Map();
    for (const order of orders) {
        for (const line of order.lines || []) {
            const pid = line.productId;
            if (!map.has(pid)) {
                map.set(pid, {
                    productId: pid,
                    productCode: line.product?.code ?? String(pid),
                    productName: line.product?.name ?? 'Unknown',
                    totalQty: 0,
                });
            }
            map.get(pid).totalQty += Number(line.quantity);
        }
    }
    const items = Array.from(map.values())
        .sort((a, b) => a.productName.localeCompare(b.productName))
        .map((item, idx) => ({ ...item, index: idx + 1 }));
    const grandTotal = items.reduce((s, i) => s + i.totalQty, 0);
    return {
        loadingCode: loadingCode || null,
        invoiceNos: orders.map(o => o.invoiceNo),
        invoiceCount: orders.length,
        multipleInvoices: orders.length !== 1,
        productCount: items.length,
        multipleProducts: items.length !== 1,
        items,
        grandTotal,
        nowFormatted: formatDate(new Date()),
    };
}

async function renderLoadingSummaryPdf(orders, loadingCode) {
    await ensureJsReport();
    const data = buildLoadingSummaryData(orders, loadingCode);
    const result = await jsreport.render({
        template: {
            content: LOADING_SUMMARY_TEMPLATE,
            engine: 'handlebars',
            recipe: 'chrome-pdf',
            chrome: { marginTop: '12mm', marginBottom: '12mm', marginLeft: '12mm', marginRight: '12mm' },
        },
        data,
    });
    return result.content;
}

const CUSTOMER_WISE_SUMMARY_TEMPLATE = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 12px; color: #1a1a1a; margin: 0; padding: 24px; }
    .doc-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 18px; padding-bottom: 14px; border-bottom: 2px solid #222; }
    .doc-title { font-size: 20px; font-weight: 700; }
    .code-badge { font-size: 13px; font-weight: 700; color: #1d6f42; background: #e8f5e9; padding: 4px 12px; border-radius: 6px; border: 1px solid #a5d6a7; }
    .doc-meta { font-size: 11px; color: #666; margin-bottom: 22px; }

    /* Customer block */
    .customer-block { margin-bottom: 0; page-break-inside: avoid; }
    .customer-header { background: #f0f4ff; border: 1px solid #c5cae9; border-radius: 6px 6px 0 0; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; }
    .customer-name { font-size: 14px; font-weight: 700; color: #1a237e; }
    .customer-meta { font-size: 11px; color: #5c6bc0; }
    .invoice-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
    .inv-chip { font-size: 10px; font-family: monospace; font-weight: 700; background: #fff; border: 1px solid #9fa8da; color: #3949ab; padding: 1px 7px; border-radius: 3px; }

    table { width: 100%; border-collapse: collapse; border: 1px solid #dde; border-top: none; }
    thead th { text-align: left; padding: 8px 10px; background: #fafafa; border-bottom: 2px solid #dde; font-size: 10px; text-transform: uppercase; color: #555; letter-spacing: 0.04em; }
    td { padding: 8px 10px; border-bottom: 1px solid #eef; font-size: 12px; }
    .num { text-align: right; }
    .subtotal-row td { font-weight: 600; background: #f5f5f5; border-top: 1.5px solid #ccc; border-bottom: none; padding: 9px 10px; }

    /* Sign & seal area */
    .sign-seal { border: 1px solid #dde; border-top: none; border-radius: 0 0 6px 6px; padding: 20px 14px 14px; display: flex; gap: 0; }
    .sign-box { flex: 1; padding-right: 20px; }
    .seal-box { flex: 1; padding-left: 20px; border-left: 1px dashed #ccc; }
    .sign-label { font-size: 10px; text-transform: uppercase; color: #888; letter-spacing: 0.05em; margin-bottom: 36px; }
    .sign-line { border-top: 1.5px solid #333; padding-top: 4px; font-size: 10px; color: #666; }

    .customer-spacer { height: 28px; }

    .footer { margin-top: 32px; padding-top: 14px; border-top: 1px solid #eee; font-size: 10px; color: #999; text-align: center; }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="doc-title">Customer-wise Loading Summary</div>
    {{#if loadingCode}}<div class="code-badge">{{loadingCode}}</div>{{/if}}
  </div>
  <div class="doc-meta">Generated {{nowFormatted}} &nbsp;·&nbsp; {{customerCount}} customer{{#if multipleCustomers}}s{{/if}} &nbsp;·&nbsp; {{invoiceCount}} invoice{{#if multipleInvoices}}s{{/if}}</div>

  {{#each customers}}
  <div class="customer-block">
    <div class="customer-header">
      <div>
        <div class="customer-name">{{this.customerName}}</div>
        {{#if this.routeName}}<div class="customer-meta">Route: {{this.routeName}}</div>{{/if}}
        <div class="invoice-chips">
          {{#each this.invoiceNos}}<span class="inv-chip">{{this}}</span>{{/each}}
        </div>
      </div>
      <div class="customer-meta" style="text-align:right">{{this.invoiceCount}} invoice{{#if this.multipleInvoices}}s{{/if}}</div>
    </div>

    <table>
      <thead>
        <tr>
          <th width="6%">#</th>
          <th width="16%">Code</th>
          <th width="58%">Product Name</th>
          <th width="20%" class="num">Qty</th>
        </tr>
      </thead>
      <tbody>
        {{#each this.items}}
        <tr>
          <td>{{this.index}}</td>
          <td><span style="font-family:monospace;font-weight:600">{{this.productCode}}</span></td>
          <td>{{this.productName}}</td>
          <td class="num">{{this.totalQty}}</td>
        </tr>
        {{/each}}
      </tbody>
      <tfoot>
        <tr class="subtotal-row">
          <td colspan="3" class="num">Customer Total</td>
          <td class="num">{{this.subtotal}}</td>
        </tr>
      </tfoot>
    </table>

    <div class="sign-seal">
      <div class="sign-box">
        <div class="sign-label">Received by (Signature)</div>
        <div class="sign-line">Name / Signature</div>
      </div>
      <div class="seal-box">
        <div class="sign-label">Company Seal</div>
        <div class="sign-line">Seal</div>
      </div>
    </div>
  </div>
  {{#unless @last}}<div class="customer-spacer"></div>{{/unless}}
  {{/each}}

  <div class="footer">Customer-wise Loading Summary{{#if loadingCode}} — {{loadingCode}}{{/if}} — {{nowFormatted}}</div>
</body>
</html>
`;

function buildCustomerWiseSummaryData(orders, loadingCode) {
    // Group orders by customerId (null → "Walk-in / No Customer")
    const customerMap = new Map();
    for (const order of orders) {
        const key = order.customerId ?? 0;
        if (!customerMap.has(key)) {
            customerMap.set(key, {
                customerId: key,
                customerName: order.customer?.name ?? 'Walk-in / No Customer',
                routeName: order.route?.name ?? null,
                invoiceNos: [],
                productMap: new Map(),
            });
        }
        const entry = customerMap.get(key);
        entry.invoiceNos.push(order.invoiceNo);
        for (const line of order.lines || []) {
            const pid = line.productId;
            if (!entry.productMap.has(pid)) {
                entry.productMap.set(pid, {
                    productId: pid,
                    productCode: line.product?.code ?? String(pid),
                    productName: line.product?.name ?? 'Unknown',
                    totalQty: 0,
                });
            }
            entry.productMap.get(pid).totalQty += Number(line.quantity);
        }
    }

    const customers = Array.from(customerMap.values()).map((c) => {
        const items = Array.from(c.productMap.values())
            .sort((a, b) => a.productName.localeCompare(b.productName))
            .map((item, idx) => ({ ...item, index: idx + 1 }));
        const subtotal = items.reduce((s, i) => s + i.totalQty, 0);
        return {
            customerName: c.customerName,
            routeName: c.routeName,
            invoiceNos: c.invoiceNos,
            invoiceCount: c.invoiceNos.length,
            multipleInvoices: c.invoiceNos.length !== 1,
            items,
            subtotal,
        };
    });

    return {
        loadingCode: loadingCode || null,
        customers,
        customerCount: customers.length,
        multipleCustomers: customers.length !== 1,
        invoiceCount: orders.length,
        multipleInvoices: orders.length !== 1,
        nowFormatted: formatDate(new Date()),
    };
}

function buildLoadingSummaryHtml(orders, loadingCode) {
    const data = buildLoadingSummaryData(orders, loadingCode);
    
    const itemRows = data.items.map(item => `
        <tr>
          <td>${item.index}</td>
          <td><span style="font-family:monospace;font-weight:600">${item.productCode}</span></td>
          <td>${item.productName}</td>
          <td class="num">${item.totalQty}</td>
        </tr>
    `).join('');

    const chips = data.invoiceNos.map(no => `<span class="inv-chip">${no}</span>`).join('');

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 12px; color: #1a1a1a; margin: 0; padding: 24px; }
    .doc-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 18px; padding-bottom: 14px; border-bottom: 2px solid #222; }
    .doc-title { font-size: 20px; font-weight: 700; }
    .code-badge { font-size: 13px; font-weight: 700; color: #1d6f42; background: #e8f5e9; padding: 4px 12px; border-radius: 6px; border: 1px solid #a5d6a7; }
    .doc-meta { font-size: 11px; color: #666; margin-bottom: 14px; }
    .invoices-section { background: #f8f9ff; border: 1px solid #dde3f5; border-radius: 6px; padding: 10px 14px; margin-bottom: 20px; }
    .invoices-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #888; font-weight: 600; margin-bottom: 8px; }
    .invoice-chips { display: flex; flex-wrap: wrap; gap: 5px; }
    .inv-chip { font-size: 10px; font-family: monospace; font-weight: 700; background: #fff; border: 1px solid #9fa8da; color: #3949ab; padding: 2px 8px; border-radius: 4px; }
    .table-wrap { border: 1px solid #dde; border-radius: 6px; overflow: hidden; }
    table { width: 100%; border-collapse: collapse; }
    thead th { text-align: left; padding: 9px 10px; background: #fafafa; border-bottom: 2px solid #dde; font-size: 10px; text-transform: uppercase; color: #555; letter-spacing: 0.04em; }
    td { padding: 9px 10px; border-bottom: 1px solid #eef; font-size: 12px; }
    tbody tr:last-child td { border-bottom: none; }
    .num { text-align: right; }
    .total-row td { font-weight: 700; background: #f5f5f5; border-top: 2px solid #333; padding: 11px 10px; }
    .footer { margin-top: 28px; padding-top: 14px; border-top: 1px solid #eee; font-size: 10px; color: #999; text-align: center; }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="doc-title">Loading Summary</div>
    ${loadingCode ? `<div class="code-badge">${loadingCode}</div>` : ''}
  </div>

  <div class="doc-meta">Generated ${data.nowFormatted} &nbsp;·&nbsp; ${data.invoiceCount} invoice${data.multipleInvoices ? 's' : ''} &nbsp;·&nbsp; ${data.productCount} product${data.multipleProducts ? 's' : ''}</div>

  <div class="invoices-section">
    <div class="invoices-label">Included Invoices</div>
    <div class="invoice-chips">
      ${chips}
    </div>
  </div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th width="6%">#</th>
          <th width="16%">Code</th>
          <th width="58%">Product Name</th>
          <th width="20%" class="num">Total Qty</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
      </tbody>
      <tfoot>
        <tr class="total-row">
          <td colspan="3" class="num">Grand Total</td>
          <td class="num">${data.grandTotal}</td>
        </tr>
      </tfoot>
    </table>
  </div>

  <div class="footer">Loading Summary${loadingCode ? ` — ${loadingCode}` : ''} — ${data.nowFormatted}</div>
</body>
</html>`;
}

function buildCustomerWiseSummaryHtml(orders, loadingCode) {
    const data = buildCustomerWiseSummaryData(orders, loadingCode);

    const customerBlocks = data.customers.map((c, index) => {
        const itemRows = c.items.map(item => `
            <tr>
              <td>${item.index}</td>
              <td><span style="font-family:monospace;font-weight:600">${item.productCode}</span></td>
              <td>${item.productName}</td>
              <td class="num">${item.totalQty}</td>
            </tr>
        `).join('');

        const chips = c.invoiceNos.map(no => `<span class="inv-chip">${no}</span>`).join('');

        const spacer = (index < data.customers.length - 1) ? '<div class="customer-spacer"></div>' : '';

        return `
      <div class="customer-block">
        <div class="customer-header">
          <div>
            <div class="customer-name">${c.customerName}</div>
            ${c.routeName ? `<div class="customer-meta">Route: ${c.routeName}</div>` : ''}
            <div class="invoice-chips">
              ${chips}
            </div>
          </div>
          <div class="customer-meta" style="text-align:right">${c.invoiceCount} invoice${c.multipleInvoices ? 's' : ''}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th width="6%">#</th>
              <th width="16%">Code</th>
              <th width="58%">Product Name</th>
              <th width="20%" class="num">Qty</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
          </tbody>
          <tfoot>
            <tr class="subtotal-row">
              <td colspan="3" class="num">Customer Total</td>
              <td class="num">${c.subtotal}</td>
            </tr>
          </tfoot>
        </table>

        <div class="sign-seal">
          <div class="sign-box">
            <div class="sign-label">Received by (Signature)</div>
            <div class="sign-line">Name / Signature</div>
          </div>
          <div class="seal-box">
            <div class="sign-label">Company Seal</div>
            <div class="sign-line">Seal</div>
          </div>
        </div>
      </div>
      ${spacer}
        `;
    }).join('');

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 12px; color: #1a1a1a; margin: 0; padding: 24px; }
    .doc-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 18px; padding-bottom: 14px; border-bottom: 2px solid #222; }
    .doc-title { font-size: 20px; font-weight: 700; }
    .code-badge { font-size: 13px; font-weight: 700; color: #1d6f42; background: #e8f5e9; padding: 4px 12px; border-radius: 6px; border: 1px solid #a5d6a7; }
    .doc-meta { font-size: 11px; color: #666; margin-bottom: 22px; }

    .customer-block { margin-bottom: 0; page-break-inside: avoid; }
    .customer-header { background: #f0f4ff; border: 1px solid #c5cae9; border-radius: 6px 6px 0 0; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; }
    .customer-name { font-size: 14px; font-weight: 700; color: #1a237e; }
    .customer-meta { font-size: 11px; color: #5c6bc0; }
    .invoice-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
    .inv-chip { font-size: 10px; font-family: monospace; font-weight: 700; background: #fff; border: 1px solid #9fa8da; color: #3949ab; padding: 1px 7px; border-radius: 3px; }

    table { width: 100%; border-collapse: collapse; border: 1px solid #dde; border-top: none; }
    thead th { text-align: left; padding: 8px 10px; background: #fafafa; border-bottom: 2px solid #dde; font-size: 10px; text-transform: uppercase; color: #555; letter-spacing: 0.04em; }
    td { padding: 8px 10px; border-bottom: 1px solid #eef; font-size: 12px; }
    .num { text-align: right; }
    .subtotal-row td { font-weight: 600; background: #f5f5f5; border-top: 1.5px solid #ccc; border-bottom: none; padding: 9px 10px; }

    .sign-seal { border: 1px solid #dde; border-top: none; border-radius: 0 0 6px 6px; padding: 20px 14px 14px; display: flex; gap: 0; }
    .sign-box { flex: 1; padding-right: 20px; }
    .seal-box { flex: 1; padding-left: 20px; border-left: 1px dashed #ccc; }
    .sign-label { font-size: 10px; text-transform: uppercase; color: #888; letter-spacing: 0.05em; margin-bottom: 36px; }
    .sign-line { border-top: 1.5px solid #333; padding-top: 4px; font-size: 10px; color: #666; }

    .customer-spacer { height: 28px; }

    .footer { margin-top: 32px; padding-top: 14px; border-top: 1px solid #eee; font-size: 10px; color: #999; text-align: center; }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="doc-title">Customer-wise Loading Summary</div>
    ${loadingCode ? `<div class="code-badge">${loadingCode}</div>` : ''}
  </div>
  <div class="doc-meta">Generated ${data.nowFormatted} &nbsp;·&nbsp; ${data.customerCount} customer${data.multipleCustomers ? 's' : ''} &nbsp;·&nbsp; ${data.invoiceCount} invoice${data.multipleInvoices ? 's' : ''}</div>

  ${customerBlocks}

  <div class="footer">Customer-wise Loading Summary${loadingCode ? ` — ${loadingCode}` : ''} — ${data.nowFormatted}</div>
</body>
</html>`;
}

async function renderCustomerWiseSummaryPdf(orders, loadingCode) {
    await ensureJsReport();
    const data = buildCustomerWiseSummaryData(orders, loadingCode);
    const result = await jsreport.render({
        template: {
            content: CUSTOMER_WISE_SUMMARY_TEMPLATE,
            engine: 'handlebars',
            recipe: 'chrome-pdf',
            chrome: { marginTop: '12mm', marginBottom: '12mm', marginLeft: '12mm', marginRight: '12mm' },
        },
        data,
    });
    return result.content;
}

const SALES_ORDERS_REPORT_TEMPLATE = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 11px; color: #111827; }
    .header { background: #0f172a; color: white; padding: 18px 24px; display: flex; justify-content: space-between; align-items: flex-start; }
    .report-title { font-size: 20px; font-weight: 700; letter-spacing: -0.3px; }
    .report-meta { font-size: 9px; color: #94a3b8; margin-top: 4px; }
    .report-date { font-size: 9px; color: #94a3b8; text-align: right; margin-top: 4px; }
    .summary { display: flex; background: #f8fafc; border-bottom: 2px solid #e2e8f0; }
    .summary-card { flex: 1; padding: 10px 14px; border-right: 1px solid #e2e8f0; }
    .summary-card:last-child { border-right: none; }
    .summary-label { font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #6b7280; margin-bottom: 3px; }
    .summary-value { font-size: 13px; font-weight: 800; color: #111827; }
    .emerald { color: #059669; } .blue { color: #2563eb; } .amber { color: #d97706; } .red { color: #dc2626; }
    table { width: 100%; border-collapse: collapse; }
    thead th { padding: 8px 10px; text-align: left; font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: #64748b; background: #f1f5f9; border-bottom: 1px solid #e2e8f0; }
    tbody tr { border-bottom: 1px solid #f1f5f9; }
    tbody tr:nth-child(even) { background: #fafafa; }
    tbody td { padding: 7px 10px; font-size: 10px; }
    tfoot td { background: #0f172a; color: white; font-weight: 700; padding: 9px 10px; font-size: 10px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .mono { font-family: 'Courier New', monospace; font-weight: 700; font-size: 10px; }
    .badge { display: inline-block; padding: 2px 5px; border-radius: 3px; font-size: 8px; font-weight: 700; text-transform: uppercase; }
    .badge-confirmed { background: #dcfce7; color: #15803d; }
    .badge-pending { background: #fef3c7; color: #b45309; }
    .badge-revoked { background: #f1f5f9; color: #64748b; }
    .pay-cash { color: #059669; font-weight: 700; }
    .pay-bank { color: #2563eb; font-weight: 700; }
    .pay-credit { color: #dc2626; font-weight: 700; }
    .pay-cheque { color: #d97706; font-weight: 700; }
    .pay-none { color: #9ca3af; }
    .footer { padding: 8px 16px; font-size: 8px; color: #9ca3af; border-top: 1px solid #e5e7eb; text-align: center; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="report-title">Sales Orders Report</div>
      <div class="report-meta">{{filterDesc}}</div>
    </div>
    <div class="report-date">Generated: {{generatedAt}}</div>
  </div>
  <div class="summary">
    <div class="summary-card"><div class="summary-label">Total Invoices</div><div class="summary-value">{{totalCount}}</div></div>
    <div class="summary-card"><div class="summary-label">Total Value</div><div class="summary-value">Rs. {{totalValue}}</div></div>
    <div class="summary-card"><div class="summary-label">Cash</div><div class="summary-value emerald">Rs. {{cashValue}}</div></div>
    <div class="summary-card"><div class="summary-label">Bank</div><div class="summary-value blue">Rs. {{bankValue}}</div></div>
    <div class="summary-card"><div class="summary-label">Cheque</div><div class="summary-value amber">Rs. {{chequeValue}}</div></div>
    <div class="summary-card"><div class="summary-label">Credit</div><div class="summary-value red">Rs. {{creditValue}}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Invoice No</th><th>Date</th><th>Customer</th><th>Hub / Warehouse</th><th>Route</th><th>Payment</th><th>Status</th><th class="num">Amount (Rs.)</th>
      </tr>
    </thead>
    <tbody>
      {{#each orders}}
      <tr>
        <td>{{this.index}}</td>
        <td class="mono">{{this.invoiceNo}}</td>
        <td>{{this.date}}</td>
        <td>{{this.customer}}</td>
        <td>{{this.warehouse}}</td>
        <td>{{this.route}}</td>
        <td class="pay-{{this.paymentTypeLower}}">{{this.paymentTypeLabel}}</td>
        <td><span class="badge badge-{{this.statusLower}}">{{this.status}}</span></td>
        <td class="num"><strong>{{this.amountFormatted}}</strong></td>
      </tr>
      {{/each}}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="8" class="num">Grand Total &mdash; {{totalCount}} invoices</td>
        <td class="num">Rs. {{totalValue}}</td>
      </tr>
    </tfoot>
  </table>
  <div class="footer">Sales Orders Report &middot; Generated {{generatedAt}} &middot; ${COMPANY.name}</div>
</body>
</html>
`;

function buildSalesOrdersReportData(orders, filterDesc) {
    let totalValue = 0;
    const byPay = { CASH: 0, BANK: 0, CREDIT: 0, CHEQUE: 0 };

    const builtOrders = orders.map((order, idx) => {
        const lines = order.lines || [];
        const amount = lines.reduce((s, l) => s + (Number(l.quantity) * Number(l.unitPrice)), 0);
        totalValue += amount;
        const pt = order.paymentType || null;
        if (pt && byPay[pt] !== undefined) byPay[pt] += amount;
        return {
            index: idx + 1,
            invoiceNo: order.invoiceNo,
            date: formatDate(order.createdAt),
            customer: order.customer?.name ?? '—',
            warehouse: order.warehouse?.name ?? '—',
            route: order.route?.name ?? '—',
            paymentTypeLower: (pt || 'none').toLowerCase(),
            paymentTypeLabel: pt || '—',
            statusLower: (order.status || '').toLowerCase(),
            status: order.status || '—',
            amountFormatted: formatMoney(amount),
        };
    });

    return {
        filterDesc: filterDesc || 'All records',
        generatedAt: formatDate(new Date()),
        totalCount: orders.length,
        totalValue: formatMoney(totalValue),
        cashValue: formatMoney(byPay.CASH),
        bankValue: formatMoney(byPay.BANK),
        chequeValue: formatMoney(byPay.CHEQUE),
        creditValue: formatMoney(byPay.CREDIT),
        orders: builtOrders,
    };
}

async function renderSalesOrdersReportPdf(orders, filterDesc) {
    await ensureJsReport();
    const data = buildSalesOrdersReportData(orders, filterDesc);
    const result = await jsreport.render({
        template: {
            content: SALES_ORDERS_REPORT_TEMPLATE,
            engine: 'handlebars',
            recipe: 'chrome-pdf',
            chrome: { marginTop: '0mm', marginBottom: '10mm', marginLeft: '0mm', marginRight: '0mm' },
        },
        data,
    });
    return result.content;
}

/**
 * Generate a real XLSX (Office Open XML) buffer for the sales orders report.
 * Zero external dependencies — uses the built-in xlsxWriter.
 */
function generateSalesOrdersReportXlsx(orders, filterDesc, options = {}) {
    const {
        showSummary = true,
        showInvoiceDetails = true,
        showProductDetails = true,
        showFinancialDetails = true
    } = options;

    const data = buildSalesOrdersReportData(orders, filterDesc);

    // ── Summary sheet ────────────────────────────────────────────────────────
    const summaryRows = [
        ['Sales Orders Report (Detailed)'],
        [filterDesc || 'All records'],
        [],
        ['Generated', data.generatedAt],
    ];

    if (showSummary) {
        summaryRows.push(['Total Invoices', Number(data.totalCount)]);
        if (showFinancialDetails) {
            summaryRows.push(['Total Value (Rs.)', Number(data.totalValue.replace(/,/g, ''))]);
            summaryRows.push([]);
            summaryRows.push(['Payment Breakdown', '']);
            summaryRows.push(['Cash (Rs.)', Number(data.cashValue.replace(/,/g, ''))]);
            summaryRows.push(['Bank (Rs.)', Number(data.bankValue.replace(/,/g, ''))]);
            summaryRows.push(['Cheque (Rs.)', Number(data.chequeValue.replace(/,/g, ''))]);
            summaryRows.push(['Credit (Rs.)', Number(data.creditValue.replace(/,/g, ''))]);
        }
    } else {
        summaryRows.push(['Summary disabled by user settings.']);
    }

    // ── Invoices sheet (Detailed with Products) ──────────────────────────────
    const headers = ['#', 'Invoice No'];
    if (showInvoiceDetails) {
        headers.push('Date', 'Customer', 'Route', 'Payment Type', 'Status');
    }
    if (showProductDetails) {
        headers.push('Product Code', 'Product Name', 'Qty');
    }
    if (showFinancialDetails) {
        headers.push('Unit Price (Rs.)', 'Total (Rs.)');
    }

    const invoiceRows = [headers];
    
    let globalIndex = 1;
    let grandTotal = 0;

    orders.forEach(order => {
        const lines = order.lines || [];
        const pt = order.paymentType || '—';
        const formattedDate = formatDate(order.createdAt);
        const customerName = order.customer?.name ?? '—';
        const routeName = order.route?.name ?? '—';
        const status = order.status || '—';

        if (!showProductDetails || lines.length === 0) {
            const row = [globalIndex++, order.invoiceNo];
            if (showInvoiceDetails) {
                row.push(formattedDate, customerName, routeName, pt, status);
            }
            if (showProductDetails) {
                row.push('—', '—', 0);
            }
            if (showFinancialDetails) {
                const orderTotal = lines.reduce((s, l) => s + (Number(l.quantity) * Number(l.unitPrice || 0)), 0);
                grandTotal += orderTotal;
                row.push(0, orderTotal);
            }
            invoiceRows.push(row);
        } else {
            lines.forEach(l => {
                const qty = Number(l.quantity) || 0;
                const price = Number(l.unitPrice) || 0;
                const total = qty * price;
                grandTotal += total;

                const row = [globalIndex++, order.invoiceNo];
                if (showInvoiceDetails) {
                    row.push(formattedDate, customerName, routeName, pt, status);
                }
                if (showProductDetails) {
                    row.push(l.product?.code || '—', l.product?.name || '—', qty);
                }
                if (showFinancialDetails) {
                    row.push(price, total);
                }
                invoiceRows.push(row);
            });
        }
    });

    invoiceRows.push([]);
    
    const totalSummaryRow = new Array(headers.length).fill('');
    totalSummaryRow[headers.length - 2] = 'Total Invoices';
    totalSummaryRow[headers.length - 1] = Number(data.totalCount);
    invoiceRows.push(totalSummaryRow);

    if (showFinancialDetails) {
        const grandTotalRow = new Array(headers.length).fill('');
        grandTotalRow[headers.length - 2] = 'Grand Total (Rs.)';
        grandTotalRow[headers.length - 1] = grandTotal;
        invoiceRows.push(grandTotalRow);
    }

    return buildXlsx([
        { name: 'Detailed Invoices', rows: invoiceRows, headerRows: 1 },
        { name: 'Summary', rows: summaryRows, headerRows: 0 },
    ]);
}

// ─── 58mm Thermal Outstanding Slip ──────────────────────────────────────────

/**
 * Builds plain HTML for a 58mm thermal-printer slip showing a customer's
 * invoice-wise outstanding balance.
 * No PDF engine needed — the frontend opens a new window and calls print().
 *
 * @param {object} customer   - { id, name, mobile, address }
 * @param {object[]} orders   - Confirmed orders with lines, creditAmount, paidAmount etc.
 * @param {string} generatedAt - Formatted date/time string
 * @returns {string} Full HTML document as a string
 */
function buildOutstandingSlipHtml(customer, orders, generatedAt) {
    const fmt = (n) => {
        const num = Number(n);
        if (Number.isNaN(num)) return '0.00';
        return num.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };
    const fmtDate = (d) => {
        if (!d) return '—';
        return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const OUTSTANDING_STATUSES = ['CREDIT', 'PARTIAL'];

    const invoiceRows = orders
        .filter(o => o.status === 'CONFIRMED' && (OUTSTANDING_STATUSES.includes(o.paymentType) || o.chequeStatus === 'RETURNED' || o.chequeStatus === 'PENDING'))
        .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime())
        .map(o => {
            const total = (o.lines || []).reduce((s, l) => s + Number(l.quantity) * Number(l.unitPrice || 0), 0);
            const paid = Number(o.paidAmount || 0);
            let balance = Number(o.creditAmount ?? (total - paid));
            if (o.chequeStatus === 'PENDING' || o.chequeStatus === 'RETURNED') {
                balance = total;
            }
            return { invoiceNo: o.invoiceNo, date: fmtDate(o.createdAt), total, paid, balance, paymentType: o.paymentType };
        });

    const grandTotal = invoiceRows.reduce((s, r) => s + r.balance, 0);

    const rows = invoiceRows.map((r, i) => `
        <tr class="${i % 2 === 1 ? 'even' : ''}">
          <td class="inv">${r.invoiceNo}</td>
          <td class="dt">${r.date}</td>
          <td class="am">${fmt(r.total)}</td>
          <td class="am bal">${fmt(r.balance)}</td>
        </tr>`).join('');

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Outstanding Slip — ${customer.name}</title>
  <style>
    @page { size: 58mm auto; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 9px;
      color: #000;
      background: #fff;
      width: 54mm;
      padding: 3mm 2mm;
    }
    .center { text-align: center; }
    .company-name {
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      text-align: center;
      line-height: 1.2;
    }
    .company-sub {
      font-size: 8px;
      text-align: center;
      color: #333;
      margin-top: 1px;
    }
    .divider { border: none; border-top: 1px dashed #000; margin: 3px 0; }
    .divider-solid { border: none; border-top: 1px solid #000; margin: 3px 0; }
    .slip-title {
      font-size: 10px;
      font-weight: 900;
      text-align: center;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin: 2px 0;
    }
    .meta-row { display: flex; justify-content: space-between; font-size: 8px; margin: 1px 0; }
    .meta-label { color: #555; }
    .customer-name { font-size: 10px; font-weight: 900; margin: 2px 0 1px; }
    .customer-sub { font-size: 8px; color: #444; margin-bottom: 1px; }
    table { width: 100%; border-collapse: collapse; font-size: 8px; margin: 2px 0; }
    thead th {
      font-size: 7.5px;
      font-weight: 900;
      text-transform: uppercase;
      padding: 2px 1px;
      border-bottom: 1px solid #000;
      text-align: left;
    }
    th.am, td.am { text-align: right; }
    td { padding: 2px 1px; vertical-align: top; }
    tr.even { background: #f5f5f5; }
    td.inv { font-weight: 700; font-size: 8px; }
    td.dt { font-size: 7.5px; color: #444; }
    td.bal { font-weight: 900; }
    .total-section {
      margin-top: 3px;
      padding: 3px 2px;
      border-top: 2px solid #000;
      border-bottom: 2px solid #000;
    }
    .total-row { display: flex; justify-content: space-between; align-items: center; }
    .total-label { font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; }
    .total-amount { font-size: 13px; font-weight: 900; }
    .footer-note { font-size: 7.5px; text-align: center; color: #555; margin-top: 4px; line-height: 1.4; }
    .invoice-count { font-size: 8px; text-align: center; color: #444; margin-top: 2px; }
    @media print {
      body { width: 54mm; }
      * { -webkit-print-color-adjust: exact !important; color-adjust: exact !important; }
    }
  </style>
</head>
<body>
  <div class="company-name">${COMPANY.name}</div>
  <div class="company-sub">${COMPANY.tagline}</div>
  <hr class="divider-solid">
  <div class="slip-title">Balance Slip</div>
  <hr class="divider">

  <div class="meta-row">
    <span class="meta-label">Date:</span>
    <span>${generatedAt}</span>
  </div>
  <hr class="divider">

  <div class="customer-name">${customer.name}</div>
  ${customer.mobile ? `<div class="customer-sub">Tel: ${customer.mobile}</div>` : ''}
  ${customer.address ? `<div class="customer-sub">${customer.address}</div>` : ''}

  <hr class="divider">

  ${invoiceRows.length > 0 ? `
  <table>
    <thead>
      <tr>
        <th>Invoice</th>
        <th>Date</th>
        <th class="am">Total</th>
        <th class="am">Balance</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="total-section">
    <div class="total-row">
      <span class="total-label">Total Outstanding</span>
      <span class="total-amount">Rs. ${fmt(grandTotal)}</span>
    </div>
  </div>

  <div class="invoice-count">${invoiceRows.length} invoice${invoiceRows.length !== 1 ? 's' : ''} outstanding</div>
  ` : `
  <div style="text-align:center;padding:8px 0;font-size:9px;">
    <strong>No outstanding invoices</strong><br>
    All bills are settled.
  </div>`}

  <hr class="divider">
  <div class="footer-note">${COMPANY.name}<br>${COMPANY.address}<br>Tel : ${COMPANY.phones}</div>
  <br>
</body>
</html>`;
}

const FINANCIAL_LEDGER_TEMPLATE = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    @page { margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 11px; color: #1a1a1a; line-height: 1.4; }
    .header { border-bottom: 3px solid #000; padding-bottom: 10px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
    .company-info h1 { font-size: 22px; font-weight: 800; text-transform: uppercase; }
    .report-title { text-align: right; }
    .report-title h2 { font-size: 18px; color: #666; }
    
    .filter-summary { background: #f5f5f5; padding: 12px; border-radius: 6px; margin-bottom: 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .filter-item { font-size: 10px; color: #555; }
    .filter-item b { color: #000; font-size: 11px; }

    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background: #333; color: #fff; padding: 8px; text-align: left; font-size: 10px; text-transform: uppercase; font-weight: 700; }
    td { padding: 8px; border-bottom: 1px solid #eee; font-size: 10px; }
    .num { text-align: right; font-family: monospace; font-size: 11px; }
    .debit { color: #b91c1c; font-weight: 600; }
    .credit { color: #15803d; font-weight: 600; }
    .balance { font-weight: 800; background: #fcfcfc; }
    
    .footer { margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px; text-align: center; font-size: 9px; color: #888; }
  </style>
</head>
<body>
  <div class="header">
    <div class="company-info">
      <h1>${COMPANY.name}</h1>
      <p>${COMPANY.tagline} · Financial Ledger</p>
    </div>
    <div class="report-title">
      <h2>LEDGER REPORT</h2>
      <p>Generated: {{nowFormatted}}</p>
    </div>
  </div>

  <div class="filter-summary">
    <div class="filter-item">Report Type: <b>{{#if customerName}}Customer Ledger{{else}}System-Wide Ledger{{/if}}</b></div>
    {{#if customerName}}<div class="filter-item">Customer: <b>{{customerName}}</b></div>{{/if}}
    {{#if refName}}<div class="filter-item">Referral Agent: <b>{{refName}}</b></div>{{/if}}
    {{#if routeName}}<div class="filter-item">Route: <b>{{routeName}}</b></div>{{/if}}
    <div class="filter-item">Period: <b>{{period}}</b></div>
  </div>

  <table>
    <thead>
      <tr>
        <th width="12%">Date</th>
        <th width="15%">Customer</th>
        <th width="12%">Route / Ref</th>
        <th width="12%">Type</th>
        <th>Description / Reference</th>
        <th width="12%" class="num">Debit (+)</th>
        <th width="12%" class="num">Credit (-)</th>
        <th width="12%" class="num">Balance</th>
      </tr>
    </thead>
    <tbody>
      {{#each items}}
      <tr>
        <td>{{this.dateFormatted}}</td>
        <td>{{this.customer.name}}</td>
        <td><small>{{this.route.name}}<br>{{this.ref.name}}</small></td>
        <td><b>{{this.type}}</b></td>
        <td>{{this.description}}<br><small style="color:#777">{{this.referenceNo}}</small></td>
        <td class="num debit">{{#if this.debit}}{{this.debitFormatted}}{{else}}—{{/if}}</td>
        <td class="num credit">{{#if this.credit}}{{this.creditFormatted}}{{else}}—{{/if}}</td>
        <td class="num balance">{{this.balanceFormatted}}</td>
      </tr>
      {{/each}}
    </tbody>
  </table>

  <div class="footer">
    <p>This is a computer-generated statement. Verified audit trail.</p>
    <p>© ${COMPANY.name}</p>
  </div>
</body>
</html>
`;

function escHtml(s) {
    if (s == null || s === '') return '';
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatLedgerAmount(n) {
    const num = Number(n);
    if (Number.isNaN(num)) return 'LKR 0.00';
    return `LKR ${num.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getBillRemainingAmount(bill) {
    if (!bill) return 0;
    let remaining = Number(bill.creditAmount) || 0;
    const orderTotal = Number(bill.orderTotal) || 0;
    const paid = Number(bill.paidAmount) || 0;
    if (remaining <= 0 && orderTotal > 0) remaining = Math.max(0, orderTotal - paid);
    return remaining;
}

function formatBillProductsInline(lines) {
    if (!lines?.length) return '';
    return lines
        .map((l) => {
            const name = l.productName || 'Item';
            const qty = Number(l.quantity) || 0;
            const unit = formatLedgerAmount(l.unitPrice);
            return `${name} × ${qty} @ ${unit}`;
        })
        .join(' · ');
}

function renderLedgerDetailsCell(plain, withBillDetails) {
    const ref = plain.referenceNo || plain.billDetails?.invoiceNo || '';
    const isInvoice = plain.type === 'INVOICE';
    const isPayment = plain.type === 'PAYMENT';
    const badgeClass = isInvoice ? 'badge-invoice' : isPayment ? 'badge-receipt' : 'badge-ref';
    const badgeLabel = isInvoice ? 'Invoice' : isPayment ? 'Payment' : plain.type || 'Entry';

    let title = ref || plain.description || badgeLabel;
    if (isPayment && ref) title = `Payment for ${ref}`;
    else if (isInvoice && ref) title = ref;

    let sub = plain.description || '';
    if (isPayment && plain.billDetails?.paymentType) {
        sub = `Method: ${formatPaymentTypeLabel(plain.billDetails.paymentType) || plain.billDetails.paymentType}`;
    } else if (isInvoice && plain.billDetails?.paymentType) {
        sub = `Payment: ${plain.billDetails.paymentType}`;
    }

    let products = '';
    if (withBillDetails && isInvoice && plain.billDetails?.lines?.length) {
        products = formatBillProductsInline(plain.billDetails.lines);
    }

    return `
      <span class="badge ${badgeClass}" style="margin-bottom:6px">${escHtml(badgeLabel)}</span>
      <div style="font-weight:700;font-size:11px;color:var(--ink)">${escHtml(title)}</div>
      ${sub && sub !== title ? `<div style="font-size:9px;color:var(--muted);margin-top:3px">${escHtml(sub)}</div>` : ''}
      ${products ? `<div style="font-size:9px;color:var(--muted);margin-top:6px;padding-top:6px;border-top:1px dashed var(--border)">${escHtml(products)}</div>` : ''}`;
}

function renderBillStatusCell(plain) {
    if (plain.type !== 'INVOICE' || !plain.billDetails) return '—';
    const bill = plain.billDetails;
    const remaining = getBillRemainingAmount(bill);
    if (remaining <= 0.01) {
        const paid = Number(bill.paidAmount) || Number(bill.orderTotal) || 0;
        return `<span class="pill-paid">Paid</span><br><span style="font-size:9px;color:var(--muted)">${formatLedgerAmount(paid)}</span>`;
    }
    return `<span class="pill-due">Due</span><br><span style="font-size:9px;color:var(--muted)">${formatLedgerAmount(remaining)}</span>`;
}

/** Print-ready HTML for financial ledger — matches invoice/receipt document design. */
function buildFinancialLedgerPrintHtml(items, filters = {}) {
    const list = sortLedgerForStatement(items || [], filters.sortOrder === 'desc' ? 'desc' : 'asc');
    const totalDebit = list.reduce((s, plain) => s + (Number(plain.debit) || 0), 0);
    const totalCredit = list.reduce((s, plain) => s + (Number(plain.credit) || 0), 0);
    const closingBalance = computeLedgerClosingBalance(list, {
        customerId: filters.customerId ? Number(filters.customerId) : null,
    });

    const withBillDetails = filters.includeBillDetails !== false;
    const isSingleCustomer = Boolean(filters.customerName || filters.customerId);
    const colCount = (isSingleCustomer ? 5 : 6) + (withBillDetails ? 1 : 0);
    const sortLabel = filters.sortOrder === 'desc' ? 'Newest first' : 'Oldest first (statement)';

    const rows = list.map((plain) => {
        const debit = Number(plain.debit) || 0;
        const credit = Number(plain.credit) || 0;
        const balance = Number(plain.balance) || 0;
        const balanceClass = balance > 0.01 ? 'pill-due' : 'pill-paid';
        const rowClass = plain.type === 'INVOICE' ? 'row-inv' : plain.type === 'PAYMENT' ? 'row-pay' : '';

        return `
      <tr class="${rowClass}">
        <td style="white-space:nowrap">${escDocHtml(formatDate(plain.date))}</td>
        ${isSingleCustomer ? '' : `<td><strong>${escDocHtml(plain.customer?.name || '—')}</strong></td>`}
        <td>${renderLedgerDetailsCell(plain, withBillDetails)}</td>
        <td class="num ${debit > 0 ? 'pill-due' : ''}" style="font-weight:600">${debit > 0 ? formatLedgerAmount(debit) : '—'}</td>
        <td class="num ${credit > 0 ? 'pill-paid' : ''}" style="font-weight:600">${credit > 0 ? formatLedgerAmount(credit) : '—'}</td>
        <td class="num ${balanceClass}" style="font-weight:800">${formatLedgerAmount(balance)}</td>
        ${withBillDetails ? `<td class="num">${renderBillStatusCell(plain)}</td>` : ''}
      </tr>`;
    }).join('');

    const nowFormatted = escDocHtml(formatDate(new Date()) + ' ' + new Date().toLocaleTimeString());
    const period = (filters.dateFrom || filters.dateTo)
        ? `${filters.dateFrom ? formatDate(filters.dateFrom) : 'Start'} – ${filters.dateTo ? formatDate(filters.dateTo) : 'Today'}`
        : 'Full history';
    const customerName = filters.customerName ? escDocHtml(filters.customerName) : null;
    const refName = filters.refName ? escDocHtml(filters.refName) : null;
    const routeName = filters.routeName ? escDocHtml(filters.routeName) : null;
    const closingLabel = customerName ? 'Closing balance' : 'Total outstanding';
    const reportScope = customerName ? 'Customer account statement' : 'System-wide financial ledger';

    const filterMetaRows = [
        `<div class="info-row"><dt>Period</dt><dd>${escDocHtml(period)}</dd></div>`,
        `<div class="info-row"><dt>Sort</dt><dd>${escDocHtml(sortLabel)}</dd></div>`,
        `<div class="info-row"><dt>Entries</dt><dd>${list.length}</dd></div>`,
        withBillDetails
            ? `<div class="info-row"><dt>Bill lines</dt><dd>Included</dd></div>`
            : `<div class="info-row"><dt>Bill lines</dt><dd>Summary only</dd></div>`,
    ];
    if (routeName) filterMetaRows.push(`<div class="info-row"><dt>Route</dt><dd>${routeName}</dd></div>`);
    if (refName) filterMetaRows.push(`<div class="info-row"><dt>Referral</dt><dd>${refName}</dd></div>`);

    const customerMetaCard = customerName
        ? `<div class="meta-card">
            <div class="meta-label">Account</div>
            <div class="customer-name">${customerName}</div>
            <p style="font-size:10px;color:var(--muted);margin-top:6px">Running balance after each transaction</p>
          </div>`
        : `<div class="meta-card">
            <div class="meta-label">Scope</div>
            <div class="customer-name" style="font-size:13px">All customers</div>
            <p style="font-size:10px;color:var(--muted);margin-top:6px">Outstanding = sum of each customer’s latest balance</p>
          </div>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Financial Ledger — ${escDocHtml(COMPANY.name)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    ${getPrintDocumentStyles()}
    .doc { max-width: 100%; }
    .screen-wrap { background: #f1f5f9; padding: 20px; min-height: 100vh; }
    @media print { .screen-wrap { background: #fff; padding: 0; } .no-print { display: none !important; } }
    .no-print {
      text-align: right;
      margin-bottom: 12px;
      max-width: 100%;
      margin-left: auto;
      margin-right: auto;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .no-print button {
      padding: 8px 16px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #fff;
      font-weight: 600;
      cursor: pointer;
      font-size: 12px;
    }
    .no-print button.primary {
      background: #1e293b;
      color: #fff;
      border-color: #1e293b;
    }
    .summary-strip {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 14px;
      margin-bottom: 20px;
    }
    @media (max-width: 640px) { .summary-strip { grid-template-columns: 1fr; } }
    .summary-tile {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px 14px;
      background: var(--surface);
    }
    .summary-tile .lbl {
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: var(--muted);
      margin-bottom: 6px;
    }
    .summary-tile .val {
      font-size: 15px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    table.data tbody tr.row-inv td { background: #fffbeb; }
    table.data tbody tr.row-pay td { background: #ecfdf5; }
    table.data tbody tr.row-inv:nth-child(even) td,
    table.data tbody tr.row-pay:nth-child(even) td { filter: none; }
    .ledger-note {
      font-size: 9px;
      color: var(--muted);
      margin: -8px 0 14px;
      line-height: 1.5;
    }
    .empty-row td {
      text-align: center;
      padding: 28px !important;
      color: var(--muted);
      font-style: italic;
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button type="button" class="primary" onclick="window.print()">Print / Save as PDF</button>
    <button type="button" onclick="window.close()">Close</button>
  </div>
  <div class="screen-wrap">
    <div class="doc" style="box-shadow:0 4px 24px rgba(15,23,42,0.08);border-radius:12px;overflow:hidden">
      <div class="brand-bar">
        <div class="brand-name">${escDocHtml(COMPANY.name)}</div>
        <div class="brand-tag">${escDocHtml(COMPANY.tagline)}</div>
        <div class="brand-meta">${COMPANY.addressHtml}</div>
      </div>
      <div class="doc-body">
        <div class="doc-title-row">
          <div>
            <div class="doc-title">Financial Ledger</div>
            <div class="doc-subtitle">${escDocHtml(reportScope)}</div>
          </div>
          <div style="text-align:right">
            <span class="badge badge-invoice">Statement</span>
            <div class="badge-ref" style="margin-top:8px">${list.length} entries</div>
          </div>
        </div>

        <div class="meta-grid">
          <div class="meta-card">
            <div class="meta-label">Report filters</div>
            <dl>${filterMetaRows.join('')}</dl>
          </div>
          ${customerMetaCard}
        </div>

        <div class="amount-hero">
          <div>
            <div class="lbl">${escDocHtml(closingLabel)}</div>
            <div style="font-size:10px;color:var(--muted);margin-top:4px">As at ${nowFormatted}</div>
          </div>
          <div class="val" style="color:${closingBalance > 0.01 ? 'var(--danger)' : 'var(--success)'}">${formatLedgerAmount(closingBalance)}</div>
        </div>

        <div class="summary-strip">
          <div class="summary-tile">
            <div class="lbl">Total invoiced (debit)</div>
            <div class="val" style="color:var(--accent)">${formatLedgerAmount(totalDebit)}</div>
          </div>
          <div class="summary-tile">
            <div class="lbl">Total paid (credit)</div>
            <div class="val" style="color:var(--success)">${formatLedgerAmount(totalCredit)}</div>
          </div>
          <div class="summary-tile">
            <div class="lbl">Transactions</div>
            <div class="val" style="color:var(--ink)">${list.length}</div>
          </div>
        </div>

        <p class="ledger-note">
          ${escDocHtml(sortLabel)}.
          ${withBillDetails
        ? 'Product lines appear under each invoice. Bill column: green = paid, red = amount still due.'
        : 'Export with “Bill details” enabled on the ledger page to include product lines.'}
        </p>

        <div class="section-head">Transactions</div>
        <table class="data">
          <thead>
            <tr>
              <th style="width:10%">Date</th>
              ${isSingleCustomer ? '' : '<th style="width:14%">Customer</th>'}
              <th>Details</th>
              <th class="num" style="width:11%">Debit</th>
              <th class="num" style="width:11%">Credit</th>
              <th class="num" style="width:12%">${isSingleCustomer ? 'Balance' : 'Owing'}</th>
              ${withBillDetails ? '<th class="num" style="width:10%">Bill</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${rows || `<tr class="empty-row"><td colspan="${colCount}">No ledger entries for the selected filters.</td></tr>`}
          </tbody>
          ${list.length ? `
          <tfoot>
            <tr>
              <td colspan="${isSingleCustomer ? 2 : 3}" class="num" style="font-weight:800">Period totals</td>
              <td class="num pill-due" style="font-weight:800">${formatLedgerAmount(totalDebit)}</td>
              <td class="num pill-paid" style="font-weight:800">${formatLedgerAmount(totalCredit)}</td>
              <td class="num ${closingBalance > 0.01 ? 'pill-due' : 'pill-paid'}" style="font-weight:800">${formatLedgerAmount(closingBalance)}</td>
              ${withBillDetails ? '<td></td>' : ''}
            </tr>
          </tfoot>
          ` : ''}
        </table>

        <div class="doc-footer">
          <p>Verified financial ledger — ${escDocHtml(COMPANY.name)}</p>
          <p style="margin-top:4px">Generated ${nowFormatted} · Computer-generated document</p>
        </div>
      </div>
    </div>
  </div>
  <script>setTimeout(function(){window.print()},400);</script>
</body>
</html>`;
}

async function renderFinancialLedgerPdf(items, filters = {}) {
    await ensureJsReport();
    
    const processedItems = items.map(item => {
        const plain = typeof item.get === 'function' ? item.get({ plain: true }) : item;
        return {
            ...plain,
            dateFormatted: formatDate(plain.date),
            debitFormatted: formatMoney(plain.debit),
            creditFormatted: formatMoney(plain.credit),
            balanceFormatted: formatMoney(plain.balance)
        };
    });

    const data = {
        items: processedItems,
        nowFormatted: formatDate(new Date()) + ' ' + new Date().toLocaleTimeString(),
        period: (filters.dateFrom || filters.dateTo) 
            ? `${filters.dateFrom ? formatDate(filters.dateFrom) : 'Start'} - ${filters.dateTo ? formatDate(filters.dateTo) : 'Today'}`
            : 'Full History',
        customerName: filters.customerName || null,
        refName: filters.refName || null,
        routeName: filters.routeName || null
    };

    const result = await jsreport.render({
        template: {
            content: FINANCIAL_LEDGER_TEMPLATE,
            engine: 'handlebars',
            recipe: 'chrome-pdf',
            chrome: { 
                marginTop: '10mm', 
                marginBottom: '10mm', 
                marginLeft: '10mm', 
                marginRight: '10mm',
                waitForNetworkIdle: true,
                printBackground: true
            },
        },
        data,
    });
    return result.content;
}

function generateFinancialLedgerCsv(items, options = {}) {
    const includeBillDetails = options.includeBillDetails !== false;
    const headers = includeBillDetails
        ? ['Date', 'Customer', 'Type', 'Reference', 'Details', 'Debit', 'Credit', 'Customer Balance', 'Bill Status', 'Bill Due/Paid']
        : ['Date', 'Customer', 'Type', 'Reference', 'Details', 'Debit', 'Credit', 'Customer Balance'];
    const rows = [];
    for (const plain of sortLedgerForStatement(items || [], options.sortOrder === 'desc' ? 'desc' : 'asc')) {
        let billStatus = '';
        let billAmount = '';
        if (plain.type === 'INVOICE' && plain.billDetails) {
            const remaining = getBillRemainingAmount(plain.billDetails);
            if (remaining <= 0.01) {
                billStatus = 'Paid';
                billAmount = Number(plain.billDetails.paidAmount) || Number(plain.billDetails.orderTotal) || 0;
            } else {
                billStatus = 'Due';
                billAmount = remaining;
            }
        }
        const products =
            includeBillDetails && plain.type === 'INVOICE' && plain.billDetails?.lines?.length
                ? formatBillProductsInline(plain.billDetails.lines)
                : '';
        const details = [plain.description, products].filter(Boolean).join(' | ');
        const base = [
            formatDate(plain.date),
            plain.customer?.name || '—',
            plain.type,
            plain.referenceNo || plain.billDetails?.invoiceNo || '',
            details,
            plain.debit,
            plain.credit,
            plain.balance,
        ];
        if (includeBillDetails) {
            base.push(billStatus, billAmount);
        }
        rows.push(base.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    }

    return [headers.join(','), ...rows].join('\n');
}

const PAYSHEET_TEMPLATE = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    @page { margin: 15mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 11px; color: #1a1a1a; line-height: 1.6; }
    .container { width: 100%; border: 1px solid #eee; padding: 20px; }
    
    /* Header */
    .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 2px solid #000; padding-bottom: 15px; }
    .company-info h1 { font-size: 22px; font-weight: 800; text-transform: uppercase; }
    .company-info p { font-size: 10px; color: #666; }
    .paysheet-title { text-align: right; }
    .paysheet-title h2 { font-size: 18px; font-weight: 800; color: #333; }
    .paysheet-title p { font-size: 12px; font-weight: 600; color: #555; }

    /* Employee Info */
    .employee-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; background: #f9f9f9; padding: 15px; border-radius: 4px; }
    .info-item { display: flex; margin-bottom: 4px; }
    .info-label { width: 100px; font-weight: 700; color: #666; font-size: 10px; text-transform: uppercase; }
    .info-value { font-weight: 600; }

    /* Tables */
    .main-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 40px; }
    .section-title { font-size: 11px; font-weight: 800; text-transform: uppercase; border-bottom: 1px solid #000; padding-bottom: 5px; margin-bottom: 10px; }
    
    table.data-table { width: 100%; border-collapse: collapse; }
    table.data-table th { text-align: left; padding: 6px 0; font-size: 9px; color: #777; border-bottom: 1px solid #eee; }
    table.data-table td { padding: 8px 0; border-bottom: 1px solid #f5f5f5; font-weight: 600; }
    table.data-table .amt { text-align: right; }

    /* Footer / Summary */
    .summary-section { margin-top: 20px; border-top: 2px solid #000; padding-top: 15px; }
    .summary-row { display: flex; justify-content: flex-end; margin-bottom: 5px; }
    .summary-label { width: 200px; text-align: right; padding-right: 20px; font-weight: 600; }
    .summary-value { width: 120px; text-align: right; font-weight: 700; }
    .net-row { font-size: 16px; font-weight: 800; margin-top: 10px; border-top: 1px solid #eee; padding-top: 10px; }

    .signature-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 100px; margin-top: 80px; }
    .sig-line { border-top: 1px solid #000; text-align: center; padding-top: 5px; font-size: 10px; font-weight: 600; }
    
    .footer { margin-top: 50px; text-align: center; font-size: 9px; color: #aaa; border-top: 1px solid #eee; padding-top: 10px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="company-info">
        <h1>${COMPANY.name}</h1>
        <p>${COMPANY.tagline} · Payslip</p>
      </div>
      <div class="paysheet-title">
        <h2>PAYSLIP</h2>
        <p>{{month}}</p>
      </div>
    </div>

    <div class="employee-grid">
      <div class="col">
        <div class="info-item"><div class="info-label">Employee:</div><div class="info-value">{{employeeName}}</div></div>
        <div class="info-item"><div class="info-label">Type:</div><div class="info-value">{{employeeType}}</div></div>
      </div>
      <div class="col">
        <div class="info-item"><div class="info-label">Generated:</div><div class="info-value">{{generatedAt}}</div></div>
        <div class="info-item"><div class="info-label">Status:</div><div class="info-value">{{paymentStatus}}</div></div>
      </div>
    </div>

    <div class="main-grid">
      <div class="section">
        <h3 class="section-title">Earnings</h3>
        <table class="data-table">
          <thead><tr><th>Description</th><th class="amt">Amount (LKR)</th></tr></thead>
          <tbody>
            {{#each earnings}}
            <tr><td>{{label}}</td><td class="amt">{{amount}}</td></tr>
            {{/each}}
          </tbody>
        </table>
      </div>
      <div class="section">
        <h3 class="section-title">Deductions</h3>
        <table class="data-table">
          <thead><tr><th>Description</th><th class="amt">Amount (LKR)</th></tr></thead>
          <tbody>
            {{#each deductions}}
            <tr><td>{{label}}</td><td class="amt">{{amount}}</td></tr>
            {{/each}}
            {{#unless deductions}}<tr><td colspan="2" style="color:#ccc; font-style:italic; font-size:9px; padding:10px 0;">No deductions recorded</td></tr>{{/unless}}
          </tbody>
        </table>
      </div>
    </div>

    <div class="summary-section">
      <div class="summary-row"><div class="summary-label">Gross Earnings</div><div class="summary-value">{{grossEarnings}}</div></div>
      <div class="summary-row"><div class="summary-label">Total Deductions</div><div class="summary-value">{{totalDeductions}}</div></div>
      <div class="summary-row net-row"><div class="summary-label">Net Payable</div><div class="summary-value">{{netPayable}}</div></div>
    </div>

    <div class="signature-grid">
      <div class="sig-line">Employer Signature</div>
      <div class="sig-line">Employee Signature</div>
    </div>

    <div class="footer">
      This is a computer generated payslip and does not require a physical signature for validity.
    </div>
  </div>
</body>
</html>
`;

async function renderPaysheetPdf(data) {
    await ensureJsReport();
    const result = await jsreport.render({
        template: {
            content: PAYSHEET_TEMPLATE,
            engine: 'handlebars',
            recipe: 'chrome-pdf',
            chrome: {
                waitForNetworkIdle: true,
                printBackground: true
            }
        },
        data: data,
    });
    return result.content;
}

module.exports = { 
    renderInvoicePdf, 
    buildTemplateData, 
    renderLoadingSummaryPdf, 
    renderCustomerWiseSummaryPdf, 
    renderSalesOrdersReportPdf, 
    buildOutstandingSlipHtml, 
    buildInvoiceHtml, 
    buildPaymentReceiptHtml,
    buildFinancialLedgerPrintHtml,
    renderFinancialLedgerPdf,
    renderPaysheetPdf,
    generateFinancialLedgerCsv,
    generateSalesOrdersReportXlsx,
    buildLoadingSummaryHtml,
    buildCustomerWiseSummaryHtml,
};
