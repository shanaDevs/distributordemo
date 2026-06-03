const express = require('express');
const router = express.Router();
const { authenticate, requirePermission } = require('../middleware/auth');
const grnController = require('../controllers/grnController');

router.get('/summary', authenticate, requirePermission('grn', 'read'), grnController.summary);
router.get('/', authenticate, requirePermission('grn', 'read'), grnController.list);
router.get('/:id', authenticate, requirePermission('grn', 'read'), grnController.getById);
router.post('/', authenticate, requirePermission('grn', 'create'), grnController.create);
router.patch('/:id/lines', authenticate, requirePermission('grn', 'update'), grnController.updateLines);
router.put('/:id/lines', authenticate, requirePermission('grn', 'update'), grnController.replaceLines);
router.post('/:id/revoke', authenticate, requirePermission('grn', 'update'), grnController.revoke);
router.post('/:id/complete', authenticate, requirePermission('grn', 'update'), grnController.complete);

module.exports = router;
