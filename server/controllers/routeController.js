const routeService = require('../services/routeService');

async function list(req, res) {
    try {
        const list = await routeService.listRoutes();
        return res.json({ success: true, data: list });
    } catch (e) {
        console.error('Route list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list routes' });
    }
}

async function getById(req, res) {
    try {
        const route = await routeService.getRouteById(req.params.id);
        if (!route) return res.status(404).json({ success: false, message: 'Route not found' });
        return res.json({ success: true, data: route });
    } catch (e) {
        console.error('Route get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get route' });
    }
}

async function create(req, res) {
    try {
        const route = await routeService.createRoute(req.body);
        return res.status(201).json({ success: true, data: route });
    } catch (e) {
        console.error('Route create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create route' });
    }
}

async function update(req, res) {
    try {
        const route = await routeService.updateRoute(req.params.id, req.body);
        if (!route) return res.status(404).json({ success: false, message: 'Route not found' });
        return res.json({ success: true, data: route });
    } catch (e) {
        console.error('Route update error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to update route' });
    }
}

async function remove(req, res) {
    try {
        const route = await routeService.deleteRoute(req.params.id);
        if (!route) return res.status(404).json({ success: false, message: 'Route not found' });
        return res.json({ success: true, message: 'Route deleted' });
    } catch (e) {
        console.error('Route delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete route' });
    }
}

async function addCustomer(req, res) {
    try {
        const { routeId } = req.params;
        const { customerId } = req.body;
        if (!customerId) return res.status(400).json({ success: false, message: 'customerId is required' });
        const result = await routeService.addCustomerToRoute(routeId, customerId);
        if (!result) return res.status(404).json({ success: false, message: 'Route or customer not found' });
        return res.json({ success: true });
    } catch (e) {
        console.error('Add customer to route error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to add customer to route' });
    }
}

async function removeCustomer(req, res) {
    try {
        const { routeId, customerId } = req.params;
        const result = await routeService.removeCustomerFromRoute(routeId, customerId);
        if (!result) return res.status(404).json({ success: false, message: 'Customer not found on this route' });
        return res.json({ success: true });
    } catch (e) {
        console.error('Remove customer from route error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to remove customer from route' });
    }
}

async function summary(req, res) {
    try {
        const data = await routeService.getSummary();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Route summary error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get summary' });
    }
}

module.exports = { list, getById, create, update, remove, addCustomer, removeCustomer, summary };
