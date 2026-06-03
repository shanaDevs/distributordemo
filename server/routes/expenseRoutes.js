const express = require('express');
const router = express.Router();
const { authenticate, requirePermission } = require('../middleware/auth');
const expenseController = require('../controllers/expenseController');

// Categories
router.get('/categories/tree', authenticate, requirePermission('expenses', 'read'), expenseController.getCategoryTree);
router.get('/categories', authenticate, requirePermission('expenses', 'read'), expenseController.listCategories);
router.post('/categories', authenticate, requirePermission('expenses', 'create'), expenseController.createCategory);
router.put('/categories/:id', authenticate, requirePermission('expenses', 'update'), expenseController.updateCategory);
router.delete('/categories/:id', authenticate, requirePermission('expenses', 'delete'), expenseController.deleteCategory);

// Expenses
router.get('/', authenticate, requirePermission('expenses', 'read'), expenseController.listExpenses);
router.post('/', authenticate, requirePermission('expenses', 'create'), expenseController.createExpense);
router.put('/:id', authenticate, requirePermission('expenses', 'update'), expenseController.updateExpense);
router.delete('/:id', authenticate, requirePermission('expenses', 'delete'), expenseController.deleteExpense);

module.exports = router;
