const purchaseOrderService = require('../services/purchaseOrderService');

async function list(req, res) {
    try {
        const { page, limit, status } = req.query;
        const result = await purchaseOrderService.listPOs({
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
            status: status || undefined,
        });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('PO list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list POs' });
    }
}

async function getById(req, res) {
    try {
        const po = await purchaseOrderService.getPOById(req.params.id);
        if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
        return res.json({ success: true, data: po });
    } catch (e) {
        console.error('PO get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get PO' });
    }
}

async function create(req, res) {
    try {
        const po = await purchaseOrderService.createPO(req.body);
        return res.status(201).json({ success: true, data: po });
    } catch (e) {
        console.error('PO create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create PO' });
    }
}

async function update(req, res) {
    try {
        const po = await purchaseOrderService.updatePO(req.params.id, req.body);
        if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
        return res.json({ success: true, data: po });
    } catch (e) {
        console.error('PO update error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to update PO' });
    }
}

async function complete(req, res) {
    try {
        const po = await purchaseOrderService.updatePOStatus(req.params.id, 'Completed');
        if (!po) return res.status(400).json({ success: false, message: 'PO not found or already completed' });
        return res.json({ success: true, data: po });
    } catch (e) {
        console.error('PO complete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to complete PO' });
    }
}

async function updateLines(req, res) {
    try {
        const po = await purchaseOrderService.updatePOLines(req.params.id, req.body.lineItems);
        if (!po) return res.status(404).json({ success: false, message: 'Purchase order not found' });
        return res.json({ success: true, data: po });
    } catch (e) {
        console.error('PO update lines error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to update lines' });
    }
}

async function remove(req, res) {
    try {
        const result = await purchaseOrderService.deletePO(req.params.id);
        if (!result) return res.status(404).json({ success: false, message: 'Purchase order not found' });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('PO delete error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Cannot delete PO' });
    }
}

async function revoke(req, res) {
    return remove(req, res);
}

async function print(req, res) {
    try {
        const html = await purchaseOrderService.getPrintHtml(req.params.id);
        if (!html) return res.status(404).json({ success: false, message: 'Purchase order not found' });
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(html);
    } catch (e) {
        console.error('PO print error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to generate print view' });
    }
}

async function convertToGRN(req, res) {
    try {
        const grn = await purchaseOrderService.convertToGRN(req.params.id);
        if (!grn) return res.status(404).json({ success: false, message: 'Purchase order not found' });
        return res.status(201).json({ success: true, data: grn });
    } catch (e) {
        console.error('PO convert to GRN error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Cannot convert to GRN' });
    }
}

async function summary(req, res) {
    try {
        const data = await purchaseOrderService.getSummary();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('PO summary error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get summary' });
    }
}

module.exports = {
    list,
    getById,
    create,
    update,
    complete,
    updateLines,
    remove,
    revoke,
    print,
    convertToGRN,
    summary,
};
