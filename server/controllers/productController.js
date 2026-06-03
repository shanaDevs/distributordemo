const productService = require('../services/productService');

async function list(req, res) {
    try {
        const { page, limit, categoryId, search } = req.query;
        const result = await productService.listProducts({
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
            categoryId: categoryId || undefined,
            search: search || undefined,
        });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('Product list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list products' });
    }
}

async function getById(req, res) {
    try {
        const prod = await productService.getProductById(req.params.id);
        if (!prod) return res.status(404).json({ success: false, message: 'Product not found' });
        return res.json({ success: true, data: prod });
    } catch (e) {
        console.error('Product get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get product' });
    }
}

async function create(req, res) {
    try {
        const prod = await productService.createProduct(req.body);
        return res.status(201).json({ success: true, data: prod });
    } catch (e) {
        console.error('Product create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create product' });
    }
}

async function update(req, res) {
    try {
        const prod = await productService.updateProduct(req.params.id, req.body);
        if (!prod) return res.status(404).json({ success: false, message: 'Product not found' });
        return res.json({ success: true, data: prod });
    } catch (e) {
        console.error('Product update error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to update product' });
    }
}

async function remove(req, res) {
    try {
        const prod = await productService.softDeleteProduct(req.params.id);
        if (!prod) return res.status(404).json({ success: false, message: 'Product not found' });
        return res.json({ success: true, message: 'Product deleted' });
    } catch (e) {
        console.error('Product delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete product' });
    }
}

async function summary(req, res) {
    try {
        const data = await productService.getSummary();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Product summary error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get summary' });
    }
}

module.exports = { list, getById, create, update, remove, summary };
