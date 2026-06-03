const categoryService = require('../services/categoryService');

async function list(req, res) {
    try {
        const list = await categoryService.listCategories({ parentId: req.query.parentId });
        return res.json({ success: true, data: list });
    } catch (e) {
        console.error('Category list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list categories' });
    }
}

async function tree(req, res) {
    try {
        const tree = await categoryService.getTree();
        return res.json({ success: true, data: tree });
    } catch (e) {
        console.error('Category tree error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get tree' });
    }
}

async function getById(req, res) {
    try {
        const cat = await categoryService.getCategoryById(req.params.id);
        if (!cat) return res.status(404).json({ success: false, message: 'Category not found' });
        return res.json({ success: true, data: cat });
    } catch (e) {
        console.error('Category get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get category' });
    }
}

async function create(req, res) {
    try {
        const cat = await categoryService.createCategory(req.body);
        return res.status(201).json({ success: true, data: cat });
    } catch (e) {
        console.error('Category create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create category' });
    }
}

async function update(req, res) {
    try {
        const cat = await categoryService.updateCategory(req.params.id, req.body);
        if (!cat) return res.status(404).json({ success: false, message: 'Category not found' });
        return res.json({ success: true, data: cat });
    } catch (e) {
        console.error('Category update error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to update category' });
    }
}

async function remove(req, res) {
    try {
        const cat = await categoryService.softDeleteCategory(req.params.id);
        if (!cat) return res.status(404).json({ success: false, message: 'Category not found' });
        return res.json({ success: true, message: 'Category deleted' });
    } catch (e) {
        console.error('Category delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete category' });
    }
}

async function summary(req, res) {
    try {
        const data = await categoryService.getSummary();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Category summary error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get summary' });
    }
}

module.exports = { list, tree, getById, create, update, remove, summary };
