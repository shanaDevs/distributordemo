const fs = require('fs');
const path = require('path');
const COMPANY = require('../config/company');

const LANWA_LOGO_PATH = path.join(__dirname, '../assets/lanwa-logo.png');
let _lanwaLogoDataUri = null;

function getLanwaLogoDataUri() {
    if (_lanwaLogoDataUri) return _lanwaLogoDataUri;
    if (!fs.existsSync(LANWA_LOGO_PATH)) return '';
    const b64 = fs.readFileSync(LANWA_LOGO_PATH).toString('base64');
    _lanwaLogoDataUri = `data:image/png;base64,${b64}`;
    return _lanwaLogoDataUri;
}

function esc(s) {
    if (s == null || s === '') return '';
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function fmtDate(d) {
    if (!d) return '—';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    const dd = String(dt.getDate()).padStart(2, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const yy = String(dt.getFullYear()).slice(-2);
    return `${dd} / ${mm} / ${yy}`;
}

function fmtDateTime(d) {
    if (!d) return '—';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return '—';
    return `${fmtDate(dt)} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

function check(mode, value) {
    return mode === value ? '☑' : '☐';
}

function buildLanwaPOPrintHtml(po) {
    const plain = po.get ? po.get({ plain: true }) : po;
    const paymentMode = plain.paymentMode || '';
    const supplyMode = plain.supplyMode || '';
    const gateDt = plain.gateDateTime || plain.orderDate || plain.createdAt;
    const logoUri = getLanwaLogoDataUri();
    const logoHtml = logoUri
        ? `<img src="${logoUri}" alt="LANWA Cement" class="lanwa-logo" />`
        : `<div class="brand">${esc(COMPANY.tagline)}</div>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Cement Purchase Order — ${esc(plain.orderNumber)}</title>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111;background:#e8e8e8;padding:16px}
.page{background:#fff;max-width:210mm;margin:0 auto;padding:12mm 14mm;border:1px solid #999}
.header-row{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px}
.logo-block{min-width:180px;max-width:220px}
.lanwa-logo{display:block;width:100%;max-width:210px;height:auto}
.logo-block .brand{font-size:16px;font-weight:900;color:#c41e3a;letter-spacing:1px}
.logo-block .web{font-size:8px;color:#555;margin-top:4px}
.addr{font-size:8px;line-height:1.35;margin-top:6px;color:#333}
.gate-box{border:1px solid #333;width:200px;font-size:9px}
.gate-box .gt{padding:3px 6px;border-bottom:1px solid #333;font-weight:700;background:#f5f5f5}
.gate-box .gr{display:grid;grid-template-columns:90px 1fr;border-bottom:1px solid #ccc}
.gate-box .gr:last-child{border-bottom:none}
.gate-box .gl{padding:4px 6px;border-right:1px solid #ccc;font-weight:600}
.gate-box .gv{padding:4px 6px;min-height:18px}
.title{text-align:center;font-size:18px;font-weight:800;margin:12px 0 10px;text-decoration:underline}
.meta-row{display:flex;justify-content:flex-end;margin-bottom:10px;font-size:11px}
.meta-row .lbl{font-weight:700;margin-right:8px}
.field-table{width:100%;border-collapse:collapse;margin-bottom:10px;font-size:10px}
.field-table td{border:1px solid #333;padding:5px 8px;vertical-align:middle}
.field-table .lbl{width:28%;font-weight:700;background:#fafafa}
.section-hdr{font-weight:800;font-size:10px;margin:10px 0 4px;text-transform:uppercase}
.pay-grid{display:grid;grid-template-columns:1fr 1fr;gap:0;border:1px solid #333;margin-bottom:10px}
.pay-left{border-right:1px solid #333;padding:8px}
.pay-right{padding:8px}
.pay-opt{margin:4px 0;font-size:10px}
.pay-detail{margin-top:8px;font-size:9px}
.pay-detail .row{display:flex;margin:3px 0}
.pay-detail .pl{width:80px;font-weight:600}
.supply-row{display:flex;flex-wrap:wrap;gap:16px;padding:8px;border:1px solid #333;margin-bottom:10px;font-size:10px}
.supply-opt{display:flex;align-items:center;gap:4px}
.prod-table{width:100%;border-collapse:collapse;margin-bottom:14px}
.prod-table th,.prod-table td{border:1px solid #333;padding:8px;text-align:center;font-size:11px}
.prod-table th{background:#f0f0f0;font-weight:800}
.prod-table .qty{font-size:14px;font-weight:700}
.footer-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:16px}
.sig-box{border:1px solid #333;min-height:70px;padding:8px;margin-top:6px}
.sig-lbl{font-size:9px;font-weight:700}
.no-print{max-width:210mm;margin:0 auto 12px;display:flex;justify-content:flex-end;gap:8px}
.btn{padding:8px 18px;border:none;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer}
.btn-print{background:#1e3a5f;color:#fff}
.btn-close{background:#eee;border:1px solid #ccc}
@media print{body{background:#fff;padding:0}.page{border:none;max-width:100%}.no-print{display:none!important}.lanwa-logo{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@page{size:A4;margin:10mm}
</style>
</head>
<body>
<div class="no-print">
  <button class="btn btn-print" onclick="window.print()">Print / Save as PDF</button>
  <button class="btn btn-close" onclick="window.close()">Close</button>
</div>
<div class="page">
  <div class="header-row">
    <div>
      <div class="logo-block">
        ${logoHtml}
        <div class="web">${esc(COMPANY.lanwaWebsite)}</div>
      </div>
      <div class="addr">
        <strong>Sales &amp; Marketing</strong><br>${esc(COMPANY.lanwaSalesAddress)}<br>${esc(COMPANY.lanwaSalesPhones)}<br><br>
        <strong>Factory</strong><br>${esc(COMPANY.lanwaFactoryAddress)}<br>${esc(COMPANY.lanwaFactoryPhones)}
      </div>
    </div>
    <div class="gate-box">
      <div class="gt">For gate Security use</div>
      <div class="gr"><div class="gl">Truck No</div><div class="gv">${esc(plain.truckNo)}</div></div>
      <div class="gr"><div class="gl">Date &amp; Time</div><div class="gv">${esc(fmtDateTime(gateDt))}</div></div>
      <div class="gr"><div class="gl">Token No</div><div class="gv">${esc(plain.gateTokenNo)}</div></div>
      <div class="gr"><div class="gl">Signature</div><div class="gv"></div></div>
    </div>
  </div>

  <div class="title">Cement Purchase Order</div>
  <div class="meta-row"><span class="lbl">Date</span><span>${esc(fmtDate(plain.orderDate))}</span></div>

  <table class="field-table">
    <tr><td class="lbl">Distributor Name</td><td>${esc(plain.distributorName || COMPANY.name)}</td></tr>
    <tr><td class="lbl">Distributor Code</td><td>${esc(plain.distributorCode)}</td></tr>
    <tr><td class="lbl">Ship to code</td><td>${esc(plain.shipToCode)}</td></tr>
    <tr><td class="lbl">Sales order Number</td><td>${esc(plain.salesOrderRef || plain.orderNumber)}</td></tr>
  </table>

  <div class="section-hdr">Payment mode / Bank Payment Reference Number</div>
  <div class="pay-grid">
    <div class="pay-left">
      <div class="pay-opt">${check(paymentMode, 'CHEQUE')} Cheque</div>
      <div class="pay-opt">${check(paymentMode, 'CASH')} Cash</div>
      <div class="pay-opt">${check(paymentMode, 'EBANKING')} E-Banking</div>
      <div class="pay-opt">${check(paymentMode, 'BANK_DRAFT')} Bank Draft</div>
      <div class="pay-opt">${check(paymentMode, 'OTHER')} Other</div>
    </div>
    <div class="pay-right">
      <div class="pay-detail">
        <div class="row"><span class="pl">Cheque No.</span><span>${esc(plain.paymentChequeNo)}</span></div>
        <div class="row"><span class="pl">Bank</span><span>${esc(plain.paymentBank)}</span></div>
        <div class="row"><span class="pl">Branch</span><span>${esc(plain.paymentBranch)}</span></div>
      </div>
    </div>
  </div>

  <div class="section-hdr">Supply mode</div>
  <div class="supply-row">
    <span class="supply-opt">${supplyMode === 'PICKUP' ? '☑' : '☐'} Pick up</span>
    <span class="supply-opt">${supplyMode === 'FACTORY' ? '☑' : '☐'} Factory (Hambantota)</span>
    <span class="supply-opt">${supplyMode === 'DELIVERED' ? '☑' : '☐'} Delivered</span>
    <span class="supply-opt">Warehouse: <strong>${esc(plain.supplyWarehouse || plain.warehouse?.name || '')}</strong></span>
  </div>

  <table class="prod-table">
    <thead>
      <tr><th>Product</th><th>OPC</th><th>PCC</th><th>PSC</th></tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Bags</strong></td>
        <td class="qty">${plain.qtyOpc ? Number(plain.qtyOpc) : ''}</td>
        <td class="qty">${plain.qtyPcc ? Number(plain.qtyPcc) : ''}</td>
        <td class="qty">${plain.qtyPsc ? Number(plain.qtyPsc) : ''}</td>
      </tr>
    </tbody>
  </table>

  <div class="footer-grid">
    <div>
      <div class="sig-lbl">Driver's Name</div>
      <div style="border-bottom:1px solid #333;min-height:22px;padding:4px 0">${esc(plain.driverName)}</div>
      <div class="sig-lbl" style="margin-top:10px">Driver's Licence Number</div>
      <div style="border-bottom:1px solid #333;min-height:22px;padding:4px 0">${esc(plain.driverLicenceNo)}</div>
      <div class="sig-lbl" style="margin-top:10px">Vehicle Plate Number</div>
      <div style="border-bottom:1px solid #333;min-height:22px;padding:4px 0">${esc(plain.vehiclePlateNumber)}</div>
    </div>
    <div>
      <div class="sig-lbl">Distributor Signature / Seal</div>
      <div class="sig-box"></div>
      <div style="text-align:center;font-size:9px;margin-top:4px;font-weight:700">Partner</div>
    </div>
  </div>

  <div style="margin-top:14px;font-size:8px;color:#666;text-align:center">
    ${esc(COMPANY.name)} · PO ${esc(plain.orderNumber)} · Generated ${new Date().toLocaleString('en-GB')}
  </div>
</div>
<script>setTimeout(function(){window.print()},400);</script>
</body>
</html>`;
}

module.exports = { buildLanwaPOPrintHtml };
