const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const paymentController = require('../controllers/paymentController');

router.get('/export', authenticate, paymentController.exportReport);
router.get('/', authenticate, paymentController.list);
router.get('/stats', authenticate, paymentController.stats);
router.get('/cheques', authenticate, paymentController.cheques);

module.exports = router;
