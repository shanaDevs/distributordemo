const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const reportController = require('../controllers/reportController');

router.get('/invoice/:id', authenticate, reportController.getInvoicePdf);
router.get('/invoice-html/:id', authenticate, reportController.getInvoiceHtml);
router.get('/payment-receipt/:paymentId', authenticate, reportController.getPaymentReceiptHtml);
router.get('/sales-orders-report', authenticate, reportController.getSalesOrdersReportExport);
router.get('/sales-orders-report/export', authenticate, reportController.getSalesOrdersReportExport);
router.post('/loading-summary', authenticate, reportController.getLoadingSummaryPdf);
router.post('/customer-wise-summary', authenticate, reportController.getCustomerWiseSummaryPdf);
router.get('/outstanding-slip/:customerId', authenticate, reportController.getOutstandingSlipHtml);
router.get('/financial-ledger', authenticate, reportController.getFinancialLedger);
router.get('/financial-ledger/export', authenticate, reportController.getFinancialLedgerExport);


module.exports = router;
