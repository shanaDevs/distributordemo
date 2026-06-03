const customerService = require('../services/customerService');

async function list(req, res) {
    try {
        const { page, limit, search, routeId, refId } = req.query;
        const data = await customerService.listCustomers({ page, limit, search, routeId, refId });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Customer list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list customers' });
    }
}

async function getById(req, res) {
    try {
        const customer = await customerService.getCustomerById(req.params.id);
        if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
        return res.json({ success: true, data: customer });
    } catch (e) {
        console.error('Customer get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get customer' });
    }
}

async function create(req, res) {
    try {
        const customer = await customerService.createCustomer(req.body);
        return res.status(201).json({ success: true, data: customer });
    } catch (e) {
        console.error('Customer create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create customer' });
    }
}

async function update(req, res) {
    try {
        const customer = await customerService.updateCustomer(req.params.id, req.body);
        if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
        return res.json({ success: true, data: customer });
    } catch (e) {
        console.error('Customer update error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to update customer' });
    }
}

async function remove(req, res) {
    try {
        const customer = await customerService.deleteCustomer(req.params.id);
        if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
        return res.json({ success: true, message: 'Customer deleted' });
    } catch (e) {
        console.error('Customer delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete customer' });
    }
}

async function getLedger(req, res) {
    try {
        const ledger = await customerService.getCustomerLedger(req.params.id);
        return res.json({ success: true, data: ledger });
    } catch (e) {
        console.error('Customer ledger error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get customer ledger' });
    }
}

async function bulkImport(req, res) {
    try {
        const { customers } = req.body;
        if (!Array.isArray(customers)) {
            return res.status(400).json({ success: false, message: 'Invalid data format' });
        }
        const results = await customerService.importCustomers(customers);
        return res.json({ success: true, data: results });
    } catch (e) {
        console.error('Customer import error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to import customers' });
    }
}

module.exports = { list, getById, create, update, remove, getLedger, bulkImport };
