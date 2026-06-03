const { Warehouse } = require('../models');

async function listWarehouses() {
    return Warehouse.findAll({ order: [['name', 'ASC']] });
}

async function getWarehouseById(id) {
    return Warehouse.findByPk(id);
}

async function createWarehouse(data) {
    const wh = await Warehouse.create({
        code: data.code,
        name: data.name,
        type: data.type || null,
    });
    return getWarehouseById(wh.id);
}

async function updateWarehouse(id, data) {
    const wh = await Warehouse.findByPk(id);
    if (!wh) return null;
    await wh.update({
        code: data.code !== undefined ? data.code : wh.code,
        name: data.name !== undefined ? data.name : wh.name,
        type: data.type !== undefined ? data.type : wh.type,
    });
    return getWarehouseById(id);
}

async function softDeleteWarehouse(id) {
    const wh = await Warehouse.findByPk(id);
    if (!wh) return null;
    await wh.destroy();
    return wh;
}

async function getSummary() {
    const total = await Warehouse.count();
    return { totalWarehouses: total };
}

module.exports = {
    listWarehouses,
    getWarehouseById,
    createWarehouse,
    updateWarehouse,
    softDeleteWarehouse,
    getSummary,
};
