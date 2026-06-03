const express = require('express');
const router = express.Router();
const { authenticate, requirePermission } = require('../middleware/auth');
const supplierController = require('../controllers/supplierController');

router.get('/', authenticate, requirePermission('purchase_orders', 'read'), supplierController.list);
router.get('/lanwa/summary', authenticate, requirePermission('purchase_orders', 'read'), supplierController.lanwaSummary);
router.post('/lanwa/payment', authenticate, requirePermission('purchase_orders', 'update'), supplierController.lanwaPayment);
router.get('/:id/payments', authenticate, requirePermission('purchase_orders', 'read'), supplierController.listPayments);
router.post('/:id/payments', authenticate, requirePermission('purchase_orders', 'update'), supplierController.createPayment);
router.put('/:id/payments/:paymentId', authenticate, requirePermission('purchase_orders', 'update'), supplierController.updatePayment);
router.get('/:id/purchase-orders', authenticate, requirePermission('purchase_orders', 'read'), supplierController.getPurchaseOrders);
router.get('/:id', authenticate, requirePermission('purchase_orders', 'read'), supplierController.getById);
router.post('/', authenticate, requirePermission('purchase_orders', 'create'), supplierController.create);
router.put('/:id', authenticate, requirePermission('purchase_orders', 'update'), supplierController.update);
router.delete('/:id', authenticate, requirePermission('purchase_orders', 'delete'), supplierController.remove);

module.exports = router;
