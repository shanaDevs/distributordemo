const stockService = require('../services/stockService');

async function list(req, res) {
    try {
        const { page, limit, warehouseId } = req.query;
        const result = await stockService.listTransactions({
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
            warehouseId: warehouseId || undefined,
        });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('Stock list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list transactions' });
    }
}

async function getById(req, res) {
    try {
        const tx = await stockService.getTransactionById(req.params.id);
        if (!tx) return res.status(404).json({ success: false, message: 'Transaction not found' });
        return res.json({ success: true, data: tx });
    } catch (e) {
        console.error('Stock get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get transaction' });
    }
}

async function summary(req, res) {
    try {
        const data = await stockService.getSummary();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Stock summary error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get summary' });
    }
}

async function clearAll(req, res) {
    try {
        await stockService.clearAllStock();
        return res.json({ success: true, data: { cleared: true } });
    } catch (e) {
        console.error('Stock clear error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to clear stock' });
    }
}

async function listAvailability(req, res) {
    try {
        const { page, limit, warehouseId } = req.query;
        const result = await stockService.listAvailability({
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
            warehouseId: warehouseId || undefined,
        });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('Stock availability error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list availability' });
    }
}

async function getLedger(req, res) {
    try {
        const { page, limit, warehouseId, productId } = req.query;
        const result = await stockService.getLedger({
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
            warehouseId: warehouseId || undefined,
            productId: productId || undefined,
        });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('Stock ledger error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get ledger' });
    }
}

module.exports = { list, getById, summary, clearAll, listAvailability, getLedger };
