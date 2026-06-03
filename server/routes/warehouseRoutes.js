const express = require('express');
const router = express.Router();
const { authenticate, requirePermission } = require('../middleware/auth');
const warehouseController = require('../controllers/warehouseController');

router.get('/summary', authenticate, requirePermission('warehouses', 'read'), warehouseController.summary);
router.get('/', authenticate, requirePermission('warehouses', 'read'), warehouseController.list);
router.get('/:id', authenticate, requirePermission('warehouses', 'read'), warehouseController.getById);
router.post('/', authenticate, requirePermission('warehouses', 'create'), warehouseController.create);
router.put('/:id', authenticate, requirePermission('warehouses', 'update'), warehouseController.update);
router.delete('/:id', authenticate, requirePermission('warehouses', 'delete'), warehouseController.remove);

module.exports = router;
