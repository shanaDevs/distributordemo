const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const customerController = require('../controllers/customerController');

router.get('/', authenticate, customerController.list);
router.get('/:id', authenticate, customerController.getById);
router.get('/:id/ledger', authenticate, customerController.getLedger);
router.post('/', authenticate, customerController.create);
router.post('/import', authenticate, customerController.bulkImport);
router.put('/:id', authenticate, customerController.update);
router.delete('/:id', authenticate, customerController.remove);

module.exports = router;
