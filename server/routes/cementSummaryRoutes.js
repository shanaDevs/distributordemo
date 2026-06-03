const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const c = require('../controllers/cementSummaryController');

router.get('/',           authenticate, c.list);
router.get('/stats',      authenticate, c.getStats);
router.get('/batches',    authenticate, c.getBatches);
router.get('/export',     authenticate, c.exportReport);
router.post('/import',    authenticate, c.importExcel);
router.delete('/batch/:batch', authenticate, c.deleteBatch);

module.exports = router;
