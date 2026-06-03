const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const routeController = require('../controllers/routeController');

router.get('/summary', authenticate, routeController.summary);
router.get('/', authenticate, routeController.list);
router.get('/:id', authenticate, routeController.getById);
router.post('/', authenticate, routeController.create);
router.put('/:id', authenticate, routeController.update);
router.delete('/:id', authenticate, routeController.remove);
router.post('/:routeId/customers', authenticate, routeController.addCustomer);
router.delete('/:routeId/customers/:customerId', authenticate, routeController.removeCustomer);

module.exports = router;
