const { Route, Customer } = require('../models');
const { Op } = require('sequelize');

async function listRoutes() {
    const routes = await Route.findAll({
        order: [['name', 'ASC']],
        include: [{
            model: Customer,
            as: 'customers',
            attributes: ['id']
        }]
    });
    return routes.map(r => {
        const plain = r.get({ plain: true });
        return {
            id: plain.id,
            name: plain.name,
            description: plain.description,
            customerCount: plain.customers ? plain.customers.length : 0,
            createdAt: plain.createdAt,
            updatedAt: plain.updatedAt
        };
    });
}

async function getRouteById(id) {
    const route = await Route.findByPk(id, {
        include: [{
            model: Customer,
            as: 'customers',
            attributes: ['id', 'name', 'nic', 'mobile', 'address']
        }]
    });
    if (!route) return null;
    const plain = route.get({ plain: true });
    const customerCount = plain.customers ? plain.customers.length : 0;
    return {
        id: plain.id,
        name: plain.name,
        description: plain.description,
        customerCount,
        customers: plain.customers || [],
        createdAt: plain.createdAt,
        updatedAt: plain.updatedAt
    };
}

async function createRoute(data) {
    const route = await Route.create({
        name: data.name,
        description: data.description || null
    });
    return getRouteById(route.id);
}

async function updateRoute(id, data) {
    const route = await Route.findByPk(id);
    if (!route) return null;
    await route.update({
        name: data.name !== undefined ? data.name : route.name,
        description: data.description !== undefined ? data.description : route.description
    });
    return getRouteById(id);
}

async function deleteRoute(id) {
    const route = await Route.findByPk(id);
    if (!route) return null;
    await route.destroy();
    return route;
}

async function addCustomerToRoute(routeId, customerId) {
    const route = await Route.findByPk(routeId);
    const customer = await Customer.findByPk(customerId);
    if (!route || !customer) return null;
    await customer.update({ routeId: Number(routeId) });
    return { success: true };
}

async function removeCustomerFromRoute(routeId, customerId) {
    const customer = await Customer.findOne({
        where: { id: customerId, routeId: routeId }
    });
    if (!customer) return null;
    await customer.update({ routeId: null });
    return { success: true };
}

async function getSummary() {
    const total = await Route.count();
    return { totalRoutes: total };
}

module.exports = {
    listRoutes,
    getRouteById,
    createRoute,
    updateRoute,
    deleteRoute,
    addCustomerToRoute,
    removeCustomerFromRoute,
    getSummary
};
