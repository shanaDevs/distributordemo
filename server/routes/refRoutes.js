const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const refController = require('../controllers/refController');

router.get('/', authenticate, refController.list);
router.get('/:id', authenticate, refController.getById);
router.post('/', authenticate, refController.create);
router.post('/:id/send-welcome-email', authenticate, refController.sendWelcomeEmail);
router.put('/:id', authenticate, refController.update);
router.delete('/:id', authenticate, refController.remove);

module.exports = router;
