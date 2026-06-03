const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const salesOrderController = require('../controllers/salesOrderController');

router.get('/availability', authenticate, salesOrderController.availability);
router.post('/generate-loading', authenticate, salesOrderController.generateLoadingBatch);
router.get('/stats', authenticate, salesOrderController.stats);
router.get('/top-customers', authenticate, salesOrderController.topCustomers);
router.get('/', authenticate, salesOrderController.list);
router.get('/:id', authenticate, salesOrderController.getById);
router.put('/:id', authenticate, salesOrderController.updateDetails);
router.post('/', authenticate, salesOrderController.initiate);
router.post('/:id/lines', authenticate, salesOrderController.addLine);
router.put('/:id/lines/:lineId', authenticate, salesOrderController.updateLine);
router.delete('/:id/lines/:lineId', authenticate, salesOrderController.removeLine);
router.post('/:id/confirm', authenticate, salesOrderController.confirm);
router.post('/:id/submit', authenticate, salesOrderController.submit);
router.post('/:id/revoke', authenticate, salesOrderController.revoke);
router.delete('/:id', authenticate, salesOrderController.deleteOrder);
router.post('/:id/settle', authenticate, salesOrderController.settleCredit);
router.post('/settle-bulk', authenticate, salesOrderController.settleBulk);
router.post('/:id/cheque-status', authenticate, salesOrderController.updateChequeStatus);

module.exports = router;
