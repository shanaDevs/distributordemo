const express = require('express');
const router = express.Router();
const { authenticate, requirePermission } = require('../middleware/auth');
const stockController = require('../controllers/stockController');

router.get('/summary', authenticate, requirePermission('stock', 'read'), stockController.summary);
router.post('/clear', authenticate, requirePermission('stock', 'delete'), stockController.clearAll);
router.get('/', authenticate, requirePermission('stock', 'read'), stockController.list);
router.get('/availability', authenticate, requirePermission('stock', 'read'), stockController.listAvailability);
router.get('/ledger', authenticate, requirePermission('stock', 'read'), stockController.getLedger);
router.get('/:id', authenticate, requirePermission('stock', 'read'), stockController.getById);

module.exports = router;
