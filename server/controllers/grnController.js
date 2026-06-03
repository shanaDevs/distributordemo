const grnService = require('../services/grnService');

async function list(req, res) {
    try {
        const { page, limit, status } = req.query;
        const result = await grnService.listGRNs({
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
            status: status || undefined,
        });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('GRN list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list GRNs' });
    }
}

async function getById(req, res) {
    try {
        const grn = await grnService.getGRNById(req.params.id);
        if (!grn) return res.status(404).json({ success: false, message: 'GRN not found' });
        return res.json({ success: true, data: grn });
    } catch (e) {
        console.error('GRN get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get GRN' });
    }
}

async function create(req, res) {
    try {
        const grn = await grnService.createGRN(req.body);
        return res.status(201).json({ success: true, data: grn });
    } catch (e) {
        console.error('GRN create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create GRN' });
    }
}

async function updateLines(req, res) {
    try {
        const grn = await grnService.updateGRNLines(req.params.id, req.body.lines || []);
        if (!grn) return res.status(404).json({ success: false, message: 'GRN not found' });
        return res.json({ success: true, data: grn });
    } catch (e) {
        console.error('GRN update lines error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to update lines' });
    }
}

async function replaceLines(req, res) {
    try {
        const grn = await grnService.replaceGRNLines(req.params.id, req.body.lineItems);
        if (!grn) return res.status(404).json({ success: false, message: 'GRN not found' });
        return res.json({ success: true, data: grn });
    } catch (e) {
        console.error('GRN replace lines error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to replace lines' });
    }
}

async function revoke(req, res) {
    try {
        const result = await grnService.revokeGRN(req.params.id);
        if (!result) return res.status(404).json({ success: false, message: 'GRN not found' });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('GRN revoke error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Cannot revoke GRN' });
    }
}

async function complete(req, res) {
    try {
        const grn = await grnService.completeGRN(req.params.id, req.body.lineItems);
        if (!grn) return res.status(404).json({ success: false, message: 'GRN not found' });
        const json = grn.toJSON ? grn.toJSON() : grn;
        const payable = grn.getDataValue?.('supplierPayable') ?? grn.supplierPayable;
        if (payable) json.supplierPayable = payable;
        return res.json({ success: true, data: json });
    } catch (e) {
        console.error('GRN complete error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to complete GRN' });
    }
}

async function summary(req, res) {
    try {
        const data = await grnService.getSummary();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('GRN summary error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get summary' });
    }
}

module.exports = { list, getById, create, updateLines, replaceLines, revoke, complete, summary };
