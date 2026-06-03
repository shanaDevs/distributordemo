const express = require('express');
const router = express.Router();
const { authenticate, requirePermission } = require('../middleware/auth');
const productController = require('../controllers/productController');

router.get('/summary', authenticate, requirePermission('products', 'read'), productController.summary);
router.get('/', authenticate, requirePermission('products', 'read'), productController.list);
router.get('/:id', authenticate, requirePermission('products', 'read'), productController.getById);
router.post('/', authenticate, requirePermission('products', 'create'), productController.create);
router.put('/:id', authenticate, requirePermission('products', 'update'), productController.update);
router.delete('/:id', authenticate, requirePermission('products', 'delete'), productController.remove);

module.exports = router;
