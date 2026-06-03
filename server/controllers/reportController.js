const COMPANY = require('../config/company');
const salesOrderService = require('../services/salesOrderService');
const financialLedgerService = require('../services/financialLedgerService');
const invoiceReportService = require('../services/invoiceReportService');
const { 
    renderLoadingSummaryPdf, 
    renderCustomerWiseSummaryPdf, 
    renderSalesOrdersReportPdf, 
    buildOutstandingSlipHtml, 
    buildInvoiceHtml, 
    buildPaymentReceiptHtml,
    buildFinancialLedgerPrintHtml,
    renderFinancialLedgerPdf,
    generateFinancialLedgerCsv,
    generateSalesOrdersReportXlsx,
    buildLoadingSummaryHtml,
    buildCustomerWiseSummaryHtml
} = invoiceReportService;

/**
 * GET /api/reports/invoice/:id
 * Returns PDF buffer with Content-Type: application/pdf.
 * Joins Sales (order), Customers, Products via salesOrderService.getSalesOrderById.
 */
async function getInvoicePdf(req, res) {
    try {
        const orderId = req.params.id;
        const order = await salesOrderService.getSalesOrderById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: 'Sales order not found' });
        }

        // Fetch customer's outstanding orders for the summary at the bottom
        let outstandingOrders = [];
        if (order.customerId) {
            const result = await salesOrderService.listSalesOrders({
                customerId: order.customerId,
                status: 'CONFIRMED',
                limit: 1000,
            });
            outstandingOrders = result.items || [];
        }

        let html = await invoiceReportService.buildInvoiceHtml(order, outstandingOrders);
        if (html.includes('</body>')) {
            html = html.replace('</body>', '<script>window.onload = function() { window.print(); }</script></body>');
        } else {
            html += '<script>window.onload = function() { window.print(); }</script>';
        }

        res.setHeader('Content-Type', 'text/html');
        res.send(html);
    } catch (e) {
        console.error('Invoice print HTML error:', e);
        return res.status(500).json({
            success: false,
            message: e.message || 'Failed to generate invoice print view',
        });
    }
}

async function getLoadingSummaryPdf(req, res) {
    try {
        const { orderIds, loadingCode } = req.body;
        if (!Array.isArray(orderIds) || orderIds.length === 0) {
            return res.status(400).json({ success: false, message: 'orderIds is required' });
        }
        const orders = await salesOrderService.getSalesOrdersByIds(orderIds);
        if (!orders.length) {
            return res.status(404).json({ success: false, message: 'No orders found' });
        }
        let html = buildLoadingSummaryHtml(orders, loadingCode || null);
        if (html.includes('</body>')) {
            html = html.replace('</body>', '<script>window.onload = function() { window.print(); }</script></body>');
        } else {
            html += '<script>window.onload = function() { window.print(); }</script>';
        }
        res.setHeader('Content-Type', 'text/html');
        res.send(html);
    } catch (e) {
        console.error('Loading summary HTML error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to generate loading summary print view' });
    }
}

async function getCustomerWiseSummaryPdf(req, res) {
    try {
        const { orderIds, loadingCode } = req.body;
        if (!Array.isArray(orderIds) || orderIds.length === 0) {
            return res.status(400).json({ success: false, message: 'orderIds is required' });
        }
        const orders = await salesOrderService.getSalesOrdersByIds(orderIds);
        if (!orders.length) {
            return res.status(404).json({ success: false, message: 'No orders found' });
        }
        let html = buildCustomerWiseSummaryHtml(orders, loadingCode || null);
        if (html.includes('</body>')) {
            html = html.replace('</body>', '<script>window.onload = function() { window.print(); }</script></body>');
        } else {
            html += '<script>window.onload = function() { window.print(); }</script>';
        }
        res.setHeader('Content-Type', 'text/html');
        res.send(html);
    } catch (e) {
        console.error('Customer-wise summary HTML error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to generate customer-wise summary print view' });
    }
}

async function getSalesOrdersReportExport(req, res) {
    try {
        const { status, loadingCode, invoiceNo, warehouseId, routeId, customerId, paymentType, search, dateFrom, dateTo, filterDesc, format } = req.query;
        const showSummary = req.query.showSummary !== 'false';
        const showInvoiceDetails = req.query.showInvoiceDetails !== 'false';
        const showProductDetails = req.query.showProductDetails !== 'false';
        const showFinancialDetails = req.query.showFinancialDetails !== 'false';

        const orders = await salesOrderService.getSalesOrdersForReport({ status, loadingCode, invoiceNo, warehouseId, routeId, customerId, paymentType, search, dateFrom, dateTo });
        if (!orders.length) return res.status(404).json({ success: false, message: 'No orders match the current filters' });
        
        const date = new Date().toISOString().slice(0, 10);
        const options = { showSummary, showInvoiceDetails, showProductDetails, showFinancialDetails };
        
        if (format === 'excel' || format === 'csv') {
            // Generate real .xlsx file (zero-dependency XLSX via xlsxWriter)
            const xlsxBuffer = generateSalesOrdersReportXlsx(orders, filterDesc || null, options);
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', `attachment; filename="sales-orders-report-${date}.xlsx"`);
            return res.send(xlsxBuffer);
        } else {
            // PDF — return print-ready HTML; browser opens it and auto-triggers print dialog
            const html = buildSalesOrdersReportPrintHtml(orders, filterDesc || null, options);
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Content-Disposition', `inline; filename="sales-orders-report-${date}.html"`);
            return res.send(html);
        }
    } catch (e) {
        console.error('Sales orders report export error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to generate report' });
    }
}

/**
 * Build a print-optimised HTML report for the sales orders.
 * No Puppeteer / Chrome / jsreport required.
 * The browser opens it in a new tab and auto-triggers window.print() so the user
 * can save as PDF using the browser's native print-to-PDF feature.
 */
function buildSalesOrdersReportPrintHtml(orders, filterDesc, options = {}) {
    const {
        showSummary = true,
        showInvoiceDetails = true,
        showProductDetails = true,
        showFinancialDetails = true
    } = options;

    function fmt(n) {
        const num = Number(n);
        if (isNaN(num)) return '0.00';
        return num.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function fmtDate(d) {
        if (!d) return '—';
        return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    let totalValue = 0;
    const byPay = { CASH: 0, BANK: 0, CREDIT: 0, CHEQUE: 0 };

    const invoiceGroups = orders.map((order, idx) => {
        const lines = order.lines || [];
        const orderAmount = lines.reduce((s, l) => s + (Number(l.quantity) * Number(l.unitPrice || 0)), 0);
        totalValue += orderAmount;
        const pt = order.paymentType || null;
        if (pt && byPay[pt] !== undefined) byPay[pt] += orderAmount;

        const statusBg  = order.status === 'CONFIRMED' ? '#dcfce7' : order.status === 'PENDING' ? '#fef3c7' : '#f1f5f9';
        const statusClr = order.status === 'CONFIRMED' ? '#15803d' : order.status === 'PENDING' ? '#b45309' : '#64748b';
        const ptClr     = pt === 'CASH' ? '#059669' : pt === 'BANK' ? '#2563eb' : pt === 'CREDIT' ? '#dc2626' : pt === 'CHEQUE' ? '#d97706' : '#9ca3af';
        const ptBg      = pt === 'CASH' ? '#e6f4ea' : pt === 'BANK' ? '#e8f0fe' : pt === 'CREDIT' ? '#fce8e6' : pt === 'CHEQUE' ? '#fff7e6' : '#f1f3f4';

        let productRows = '';
        if (showProductDetails) {
            productRows = lines.map((l, lIdx) => {
                const qty = Number(l.quantity) || 0;
                const price = Number(l.unitPrice) || 0;
                const lineTotal = qty * price;
                
                if (showFinancialDetails) {
                    return `<tr>
                      <td class="idx" style="width: 30px;">${lIdx + 1}</td>
                      <td class="mono" style="width: 100px;">${l.product?.code || '—'}</td>
                      <td>${l.product?.name || '—'}</td>
                      <td class="num" style="width: 70px;">${qty}</td>
                      <td class="num" style="width: 100px;">Rs. ${fmt(price)}</td>
                      <td class="num" style="width: 120px;">Rs. ${fmt(lineTotal)}</td>
                    </tr>`;
                } else {
                    return `<tr>
                      <td class="idx" style="width: 30px;">${lIdx + 1}</td>
                      <td class="mono" style="width: 120px;">${l.product?.code || '—'}</td>
                      <td>${l.product?.name || '—'}</td>
                      <td class="num" style="width: 100px;">${qty}</td>
                    </tr>`;
                }
            }).join('');
        }

        let linesContent = '';
        if (showProductDetails) {
            linesContent = lines.length > 0 
                ? `<table class="items-table">
                     <thead>
                       <tr>
                         <th>#</th>
                         <th>Code</th>
                         <th>Product Name</th>
                         <th class="num">Qty</th>
                         ${showFinancialDetails ? '<th class="num">Unit Price</th><th class="num">Total</th>' : ''}
                       </tr>
                     </thead>
                     <tbody>
                       ${productRows}
                     </tbody>
                   </table>`
                : `<div class="no-items">No products listed in this order.</div>`;
        }

        const groupLeft = `
          <span class="idx-badge">${idx + 1}</span>
          <span class="inv-no">${order.invoiceNo || '—'}</span>
          ${showInvoiceDetails ? `
            <span class="group-meta">${fmtDate(order.createdAt)}</span>
            <span class="group-meta">&middot; 👤 ${order.customer?.name || '—'}</span>
            <span class="group-meta">&middot; 📍 ${order.route?.name || '—'}</span>
          ` : ''}
        `;

        const groupRight = `
          ${showInvoiceDetails ? `
            <span class="badge" style="background:${ptBg};color:${ptClr}">${pt || '—'}</span>
            <span class="badge" style="background:${statusBg};color:${statusClr}">${order.status || '—'}</span>
          ` : ''}
          ${showFinancialDetails ? `<span class="group-total">Rs. ${fmt(orderAmount)}</span>` : ''}
        `;

        return `
        <div class="invoice-group">
          <div class="group-header">
            <div class="group-left">${groupLeft}</div>
            <div class="group-right">${groupRight}</div>
          </div>
          ${showProductDetails ? `<div class="group-body">${linesContent}</div>` : ''}
        </div>`;
    }).join('');

    const generatedAt = fmtDate(new Date());

    let summarySection = '';
    if (showSummary) {
        if (showFinancialDetails) {
            summarySection = `
            <div class="summary">
              <div class="sc"><div class="sl">Total Invoices</div><div class="sv">${orders.length}</div></div>
              <div class="sc"><div class="sl">Total Value</div><div class="sv">Rs. ${fmt(totalValue)}</div></div>
              <div class="sc"><div class="sl">Cash</div><div class="sv" style="color:#059669">Rs. ${fmt(byPay.CASH)}</div></div>
              <div class="sc"><div class="sl">Bank</div><div class="sv" style="color:#2563eb">Rs. ${fmt(byPay.BANK)}</div></div>
              <div class="sc"><div class="sl">Cheque</div><div class="sv" style="color:#d97706">Rs. ${fmt(byPay.CHEQUE)}</div></div>
              <div class="sc"><div class="sl">Credit</div><div class="sv" style="color:#dc2626">Rs. ${fmt(byPay.CREDIT)}</div></div>
            </div>`;
        } else {
            summarySection = `
            <div class="summary">
              <div class="sc" style="border-right:none"><div class="sl">Total Invoices</div><div class="sv">${orders.length}</div></div>
            </div>`;
        }
    }

    const grandTotalCard = `
      <div class="grand-total-card">
        <div class="gt-left">Grand Total (${orders.length} invoice${orders.length !== 1 ? 's' : ''})</div>
        ${showFinancialDetails ? `<div class="gt-right">Rs. ${fmt(totalValue)}</div>` : ''}
      </div>
    `;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Detailed Sales Orders Report — ${generatedAt}</title>
  <style>
    /* ── Reset ── */
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    /* ── Screen styles ── */
    body {
      font-family: 'Segoe UI', system-ui, Arial, sans-serif;
      font-size: 11px;
      color: #111827;
      background: #f1f5f9;
      padding: 24px;
    }
    .page {
      background: #fff;
      max-width: 960px;
      margin: 0 auto;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0,0,0,.12);
      overflow: hidden;
    }

    /* ── Header ── */
    .header {
      background: linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%);
      color: #fff;
      padding: 22px 28px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .header-title  { font-size: 22px; font-weight: 800; letter-spacing: -.4px; }
    .header-filter { font-size: 10px; color: #94a3b8; margin-top: 4px; }
    .header-date   { font-size: 10px; color: #94a3b8; text-align: right; margin-top: 4px; }

    /* ── Summary cards ── */
    .summary {
      display: flex;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }
    .sc {
      flex: 1;
      padding: 12px 16px;
      border-right: 1px solid #e2e8f0;
    }
    .sc:last-child { border-right: none; }
    .sl { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; color: #6b7280; margin-bottom: 4px; }
    .sv { font-size: 16px; font-weight: 800; color: #111827; }

    /* ── Detailed Invoice Groups ── */
    .report-body {
      padding: 24px;
      background: #fff;
    }
    .invoice-group {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      margin-bottom: 20px;
      overflow: hidden;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
      page-break-inside: avoid;
    }
    .group-header {
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      padding: 10px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }
    .group-left {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .idx-badge {
      background: #64748b;
      color: #fff;
      font-size: 9px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .inv-no {
      font-family: monospace;
      font-weight: 800;
      font-size: 12px;
      color: #0f172a;
    }
    .group-meta {
      font-size: 10px;
      color: #64748b;
    }
    .group-right {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .group-total {
      font-size: 12px;
      font-weight: 800;
      color: #0f172a;
      margin-left: 8px;
    }
    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: .3px;
    }

    .group-body {
      padding: 8px 12px;
    }
    .no-items {
      font-size: 10px;
      color: #94a3b8;
      padding: 10px 0;
      text-align: center;
      font-style: italic;
    }

    /* ── Sub Table ── */
    table.items-table {
      width: 100%;
      border-collapse: collapse;
    }
    table.items-table thead th {
      padding: 6px 8px;
      text-align: left;
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: .4px;
      color: #64748b;
      background: none;
      border-bottom: 1px solid #e2e8f0;
    }
    table.items-table tbody td {
      padding: 6px 8px;
      font-size: 10px;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: middle;
      background: none !important;
    }
    table.items-table tbody tr:last-child td {
      border-bottom: none;
    }

    .idx  { color: #9ca3af; }
    .mono { font-family: 'Courier New', monospace; font-weight: 600; }
    .num  { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }

    /* ── Report Grand Total Row ── */
    .grand-total-card {
      background: #0f172a;
      color: #fff;
      border-radius: 8px;
      padding: 16px 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 24px;
    }
    .gt-left {
      font-size: 12px;
      font-weight: 700;
      color: #94a3b8;
    }
    .gt-right {
      font-size: 18px;
      font-weight: 800;
    }

    /* ── Footer ── */
    .footer {
      padding: 16px 28px;
      font-size: 9px;
      color: #9ca3af;
      text-align: center;
      border-top: 1px solid #f1f5f9;
    }

    /* ── Print ── */
    @media print {
      body { background: none; padding: 0; }
      .page { box-shadow: none; border-radius: 0; max-width: 100%; }
      .no-print { display: none !important; }
      .report-body { padding: 0; }
      .invoice-group { border-radius: 0; margin-bottom: 15px; }
    }
    @page { size: A4 portrait; margin: 10mm; }
  </style>
</head>
<body>
  <!-- Print button (hidden when printing) -->
  <div class="no-print" style="max-width:960px;margin:0 auto 16px;display:flex;justify-content:flex-end;gap:10px">
    <button onclick="window.print()"
      style="background:linear-gradient(135deg,#0f172a,#1e3a5f);color:#fff;border:none;padding:10px 24px;
             border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:8px">
      🖨️ Print / Save as PDF
    </button>
    <button onclick="window.close()"
      style="background:#f1f5f9;color:#64748b;border:1px solid #e2e8f0;padding:10px 20px;
             border-radius:8px;font-size:13px;font-weight:600;cursor:pointer">
      ✕ Close
    </button>
  </div>

  <div class="page">
    <!-- Header -->
    <div class="header">
      <div>
        <div class="header-title">Detailed Sales Orders Report</div>
        <div class="header-filter">${filterDesc ? filterDesc : 'All records'}</div>
      </div>
      <div class="header-date">Generated: ${generatedAt}</div>
    </div>

    <!-- Summary -->
    ${summarySection}

    <div class="report-body">
      ${invoiceGroups}
      ${grandTotalCard}
    </div>

    <div class="footer">Sales Orders Report &middot; Generated ${generatedAt} &middot; ${COMPANY.name}</div>
  </div>

  <script>
    // Auto-trigger print dialog immediately
    setTimeout(function() { window.print(); }, 300);
  </script>
</body>
</html>`;
}


/**
 * GET /api/reports/outstanding-slip/:customerId
 * Returns a 58mm thermal-printer-optimised HTML slip for the customer's
 * outstanding invoices. The client opens it in a new window and prints.
 */
async function getOutstandingSlipHtml(req, res) {
    try {
        const customerId = req.params.customerId;
        if (!customerId) {
            return res.status(400).json({ success: false, message: 'customerId is required' });
        }

        // Fetch all CONFIRMED orders for this customer that have outstanding balance
        const result = await salesOrderService.listSalesOrders({
            customerId: Number(customerId),
            status: 'CONFIRMED',
            limit: 1000,
        });

        const orders = result.items || [];

        // Get customer info from first order, or query separately
        const firstOrder = orders.find(o => o.customer?.id);
        const customer = firstOrder?.customer
            ? { id: firstOrder.customer.id, name: firstOrder.customer.name, mobile: firstOrder.customer.mobile || '', address: firstOrder.customer.address || '' }
            : { id: Number(customerId), name: 'Customer', mobile: '', address: '' };

        const now = new Date();
        const generatedAt = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
            ' ' + now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

        const html = buildOutstandingSlipHtml(customer, orders, generatedAt);

        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
    } catch (e) {
        console.error('Outstanding slip error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to generate slip' });
    }
}

/**
 * GET /api/reports/invoice-html/:id
 * Returns a clean HTML version of the invoice for instant in-app preview.
 */
async function getInvoiceHtml(req, res) {
    try {
        const orderId = req.params.id;
        const order = await salesOrderService.getSalesOrderById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        // Fetch customer's outstanding orders for the summary at the bottom
        let outstandingOrders = [];
        if (order.customerId) {
            const result = await salesOrderService.listSalesOrders({
                customerId: order.customerId,
                status: 'CONFIRMED',
                limit: 1000,
            });
            outstandingOrders = result.items || [];
        }

        const html = buildInvoiceHtml(order, outstandingOrders);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
    } catch (e) {
        console.error('Invoice HTML error:', e);
        res.status(500).json({ success: false, message: 'Failed to generate invoice preview' });
    }
}

/**
 * GET /api/reports/payment-receipt/:paymentId
 * Returns a clean HTML receipt for a specific payment.
 */
async function getPaymentReceiptHtml(req, res) {
    try {
        const { paymentId } = req.params;
        const { RefPayment, SalesOrder, Customer } = require('../models');
        
        const payment = await RefPayment.findByPk(paymentId);
        if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });
        
        const order = await SalesOrder.findByPk(payment.salesOrderId);
        const customer = order ? await Customer.findByPk(order.customerId) : null;
        
        const html = buildPaymentReceiptHtml(payment, order, customer);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
    } catch (e) {
        console.error('Payment receipt error:', e);
        res.status(500).json({ success: false, message: 'Failed to generate payment receipt' });
    }
}

async function getFinancialLedger(req, res) {
    try {
        await financialLedgerService.syncLedgerRefFromSalesOrders();
        const { refId, routeId, customerId, dateFrom, dateTo, includeBillDetails, sortOrder } = req.query;
        const data = await financialLedgerService.getLedgerSummary({ 
            refId: refId ? Number(refId) : null,
            routeId: routeId ? Number(routeId) : null,
            customerId: customerId ? Number(customerId) : null,
            dateFrom,
            dateTo,
            includeBillDetails: includeBillDetails !== 'false',
            sortOrder: sortOrder === 'desc' ? 'desc' : 'asc',
        });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Financial ledger error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get financial ledger' });
    }
}

async function getFinancialLedgerExport(req, res) {
    try {
        await financialLedgerService.syncLedgerRefFromSalesOrders();
        const { refId, routeId, customerId, dateFrom, dateTo, format, customerName, refName, routeName, includeBillDetails, sortOrder } = req.query;
        const withBills = includeBillDetails !== 'false';
        const order = sortOrder === 'desc' ? 'desc' : 'asc';
        const items = await financialLedgerService.getLedgerSummary({ 
            refId: refId ? Number(refId) : null,
            routeId: routeId ? Number(routeId) : null,
            customerId: customerId ? Number(customerId) : null,
            dateFrom,
            dateTo,
            includeBillDetails: withBills,
            sortOrder: order,
        });

        if (format === 'pdf') {
            const html = buildFinancialLedgerPrintHtml(items, {
                dateFrom,
                dateTo,
                customerName,
                refName,
                routeName,
                customerId: customerId ? Number(customerId) : null,
                includeBillDetails: withBills,
                sortOrder: order,
            });
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Content-Disposition', 'inline; filename="financial-ledger.html"');
            return res.send(html);
        } else {
            const csv = generateFinancialLedgerCsv(items, { includeBillDetails: withBills, sortOrder: order });
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', 'attachment; filename="financial-ledger.csv"');
            return res.send(csv);
        }
    } catch (e) {
        console.error('Financial ledger export error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to export financial ledger' });
    }
}

module.exports = { 
    getInvoicePdf, 
    getLoadingSummaryPdf, 
    getCustomerWiseSummaryPdf, 
    getSalesOrdersReportExport,
    getOutstandingSlipHtml, 
    getInvoiceHtml, 
    getPaymentReceiptHtml,
    getFinancialLedger,
    getFinancialLedgerExport
};

