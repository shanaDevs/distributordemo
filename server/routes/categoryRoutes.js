const express = require('express');
const router = express.Router();
const { authenticate, requirePermission } = require('../middleware/auth');
const categoryController = require('../controllers/categoryController');

router.get('/summary', authenticate, requirePermission('categories', 'read'), categoryController.summary);
router.get('/tree', authenticate, requirePermission('categories', 'read'), categoryController.tree);
router.get('/', authenticate, requirePermission('categories', 'read'), categoryController.list);
router.get('/:id', authenticate, requirePermission('categories', 'read'), categoryController.getById);
router.post('/', authenticate, requirePermission('categories', 'create'), categoryController.create);
router.put('/:id', authenticate, requirePermission('categories', 'update'), categoryController.update);
router.delete('/:id', authenticate, requirePermission('categories', 'delete'), categoryController.remove);

module.exports = router;
