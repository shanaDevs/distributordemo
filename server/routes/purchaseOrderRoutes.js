const express = require('express');
const router = express.Router();
const { authenticate, requirePermission } = require('../middleware/auth');
const purchaseOrderController = require('../controllers/purchaseOrderController');

router.get('/summary', authenticate, requirePermission('purchase_orders', 'read'), purchaseOrderController.summary);
router.get('/', authenticate, requirePermission('purchase_orders', 'read'), purchaseOrderController.list);
router.get('/:id/print', authenticate, requirePermission('purchase_orders', 'read'), purchaseOrderController.print);
router.get('/:id', authenticate, requirePermission('purchase_orders', 'read'), purchaseOrderController.getById);
router.post('/', authenticate, requirePermission('purchase_orders', 'create'), purchaseOrderController.create);
router.put('/:id', authenticate, requirePermission('purchase_orders', 'update'), purchaseOrderController.update);
router.post('/:id/complete', authenticate, requirePermission('purchase_orders', 'update'), purchaseOrderController.complete);
router.put('/:id/lines', authenticate, requirePermission('purchase_orders', 'update'), purchaseOrderController.updateLines);
router.delete('/:id', authenticate, requirePermission('purchase_orders', 'update'), purchaseOrderController.remove);
router.post('/:id/revoke', authenticate, requirePermission('purchase_orders', 'update'), purchaseOrderController.revoke);
router.post('/:id/convert-to-grn', authenticate, requirePermission('purchase_orders', 'create'), purchaseOrderController.convertToGRN);

module.exports = router;
