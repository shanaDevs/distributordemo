const expenseService = require('../services/expenseService');

// Category Controllers
async function listCategories(req, res) {
    try {
        const data = await expenseService.listCategories({ parentId: req.query.parentId });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Expense Category list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list categories' });
    }
}

async function getCategoryTree(req, res) {
    try {
        const data = await expenseService.getCategoryTree();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Expense Category tree error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get tree' });
    }
}

async function createCategory(req, res) {
    try {
        const data = await expenseService.createCategory(req.body);
        return res.status(201).json({ success: true, data });
    } catch (e) {
        console.error('Expense Category create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create category' });
    }
}

async function updateCategory(req, res) {
    try {
        const data = await expenseService.updateCategory(req.params.id, req.body);
        if (!data) return res.status(404).json({ success: false, message: 'Category not found' });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Expense Category update error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to update category' });
    }
}

async function deleteCategory(req, res) {
    try {
        const data = await expenseService.deleteCategory(req.params.id);
        if (!data) return res.status(404).json({ success: false, message: 'Category not found' });
        return res.json({ success: true, message: 'Category deleted' });
    } catch (e) {
        console.error('Expense Category delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete category' });
    }
}

// Expense Controllers
async function listExpenses(req, res) {
    try {
        const filters = {
            categoryId: req.query.categoryId,
            startDate: req.query.startDate,
            endDate: req.query.endDate,
            page: req.query.page,
            limit: req.query.limit,
        };
        const data = await expenseService.listExpenses(filters);
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Expense list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list expenses' });
    }
}

async function createExpense(req, res) {
    try {
        const data = await expenseService.createExpense({
            ...req.body,
            userId: req.user ? req.user.id : null
        });
        return res.status(201).json({ success: true, data });
    } catch (e) {
        console.error('Expense create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create expense' });
    }
}

async function updateExpense(req, res) {
    try {
        const data = await expenseService.updateExpense(req.params.id, req.body);
        if (!data) return res.status(404).json({ success: false, message: 'Expense not found' });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Expense update error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to update expense' });
    }
}

async function deleteExpense(req, res) {
    try {
        const data = await expenseService.deleteExpense(req.params.id);
        if (!data) return res.status(404).json({ success: false, message: 'Expense not found' });
        return res.json({ success: true, message: 'Expense deleted' });
    } catch (e) {
        console.error('Expense delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete expense' });
    }
}

module.exports = {
    listCategories,
    getCategoryTree,
    createCategory,
    updateCategory,
    deleteCategory,
    listExpenses,
    createExpense,
    updateExpense,
    deleteExpense
};
