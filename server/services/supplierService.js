const { Op } = require('sequelize');
const { Supplier, PurchaseOrder, Warehouse } = require('../models');
const { LANWA_SUPPLIER_NAME } = require('./lanwaSupplierService');

function isLanwaSupplier(supplier) {
    if (!supplier) return false;
    const name = String(supplier.name || '').toUpperCase();
    return name.includes('LANWA') || supplier.name === LANWA_SUPPLIER_NAME;
}

const SUPPLIER_ATTRS = ['id', 'name', 'contactPerson', 'phone', 'email', 'address', 'category', 'defaultTaxInfo', 'terms', 'outstandingBalance', 'createdAt', 'updatedAt'];

async function listSuppliers({ search, page = 1, limit = 25 } = {}) {
    const where = {};
    if (search && search.trim()) {
        const q = `%${search.trim()}%`;
        where[Op.or] = [
            { name: { [Op.like]: q } },
            { category: { [Op.like]: q } },
        ];
    }
    const limitVal = Math.max(1, Number(limit) || 25);
    const pageVal = Math.max(1, Number(page) || 1);
    const { count, rows } = await Supplier.findAndCountAll({
        where,
        order: [['name', 'ASC']],
        attributes: SUPPLIER_ATTRS,
        limit: limitVal,
        offset: (pageVal - 1) * limitVal,
    });
    return {
        items: rows,
        total: count,
        page: pageVal,
        limit: limitVal,
        totalPages: Math.ceil(count / limitVal) || 1,
    };
}

async function getSupplierById(id) {
    return Supplier.findByPk(id, { attributes: SUPPLIER_ATTRS });
}

async function createSupplier(data) {
    const s = await Supplier.create({
        name: data.name,
        contactPerson: data.contactPerson || null,
        phone: data.phone || null,
        email: data.email || null,
        address: data.address || null,
        category: data.category || null,
        defaultTaxInfo: data.defaultTaxInfo || null,
        terms: data.terms || null,
    });
    return getSupplierById(s.id);
}

async function updateSupplier(id, data) {
    const s = await Supplier.findByPk(id);
    if (!s) return null;
    await s.update({
        name: data.name !== undefined ? data.name : s.name,
        contactPerson: data.contactPerson !== undefined ? data.contactPerson : s.contactPerson,
        phone: data.phone !== undefined ? data.phone : s.phone,
        email: data.email !== undefined ? data.email : s.email,
        address: data.address !== undefined ? data.address : s.address,
        category: data.category !== undefined ? data.category : s.category,
        defaultTaxInfo: data.defaultTaxInfo !== undefined ? data.defaultTaxInfo : s.defaultTaxInfo,
        terms: data.terms !== undefined ? data.terms : s.terms,
    });
    return getSupplierById(id);
}

async function softDeleteSupplier(id) {
    const s = await Supplier.findByPk(id);
    if (!s) return null;
    await s.destroy();
    return s;
}

async function getPurchaseOrdersBySupplierId(supplierId) {
    const supplier = await Supplier.findByPk(supplierId);
    if (!supplier) return null;

    if (isLanwaSupplier(supplier)) {
        await PurchaseOrder.update(
            { supplierId: supplier.id },
            { where: { supplierId: null } }
        );
    }

    const where = isLanwaSupplier(supplier)
        ? { [Op.or]: [{ supplierId: supplier.id }, { supplierId: null }] }
        : { supplierId: supplier.id };

    const pos = await PurchaseOrder.findAll({
        where,
        order: [['orderDate', 'DESC'], ['id', 'DESC']],
        attributes: ['id', 'orderNumber', 'status', 'orderDate', 'warehouseId'],
        include: [{ model: Warehouse, as: 'warehouse', attributes: ['id', 'name'] }],
    });
    return pos;
}

module.exports = {
    listSuppliers,
    getSupplierById,
    createSupplier,
    updateSupplier,
    softDeleteSupplier,
    getPurchaseOrdersBySupplierId,
};
