const warehouseService = require('../services/warehouseService');

async function list(req, res) {
    try {
        const list = await warehouseService.listWarehouses();
        return res.json({ success: true, data: list });
    } catch (e) {
        console.error('Warehouse list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list warehouses' });
    }
}

async function getById(req, res) {
    try {
        const wh = await warehouseService.getWarehouseById(req.params.id);
        if (!wh) return res.status(404).json({ success: false, message: 'Warehouse not found' });
        return res.json({ success: true, data: wh });
    } catch (e) {
        console.error('Warehouse get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get warehouse' });
    }
}

async function create(req, res) {
    try {
        const wh = await warehouseService.createWarehouse(req.body);
        return res.status(201).json({ success: true, data: wh });
    } catch (e) {
        console.error('Warehouse create error:', e);
        if (e.name === 'SequelizeUniqueConstraintError') {
            return res.status(400).json({ success: false, message: 'Code already exists' });
        }
        return res.status(500).json({ success: false, message: e.message || 'Failed to create warehouse' });
    }
}

async function update(req, res) {
    try {
        const wh = await warehouseService.updateWarehouse(req.params.id, req.body);
        if (!wh) return res.status(404).json({ success: false, message: 'Warehouse not found' });
        return res.json({ success: true, data: wh });
    } catch (e) {
        console.error('Warehouse update error:', e);
        if (e.name === 'SequelizeUniqueConstraintError') {
            return res.status(400).json({ success: false, message: 'Code already exists' });
        }
        return res.status(500).json({ success: false, message: e.message || 'Failed to update warehouse' });
    }
}

async function remove(req, res) {
    try {
        const wh = await warehouseService.softDeleteWarehouse(req.params.id);
        if (!wh) return res.status(404).json({ success: false, message: 'Warehouse not found' });
        return res.json({ success: true, message: 'Warehouse deleted' });
    } catch (e) {
        console.error('Warehouse delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete warehouse' });
    }
}

async function summary(req, res) {
    try {
        const data = await warehouseService.getSummary();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Warehouse summary error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get summary' });
    }
}

module.exports = { list, getById, create, update, remove, summary };
