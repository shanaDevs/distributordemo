const { Product, Category } = require('../models');
const { sequelize, Sequelize } = require('../config/database');

async function listProducts({ page = 1, limit = 20, categoryId, search } = {}) {
    const where = {};
    if (categoryId !== undefined && categoryId !== null && categoryId !== '') {
        where.categoryId = categoryId === 'null' || categoryId === '0' ? null : categoryId;
    }
    if (search) {
        const { Op } = Sequelize;
        where[Op.or] = [
            sequelize.where(sequelize.fn('LOWER', sequelize.col('name')), { [Op.like]: `%${search.toLowerCase()}%` }),
            sequelize.where(sequelize.fn('LOWER', sequelize.col('code')), { [Op.like]: `%${search.toLowerCase()}%` }),
        ];
    }
    const offset = (page - 1) * limit;
    const { count, rows } = await Product.findAndCountAll({
        where,
        limit,
        offset,
        include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'code'] }],
        order: [['id', 'DESC']],
    });
    return { items: rows, total: count, page, limit, totalPages: Math.ceil(count / limit) };
}

async function getProductById(id) {
    return Product.findByPk(id, {
        include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'code'] }],
    });
}

async function createProduct(data) {
    const prod = await Product.create({
        categoryId: data.categoryId || null,
        code: data.code,
        name: data.name,
        description: data.description || null,
        size: data.size || null,
        mrp: parseDecimal(data.mrp),
        costing: parseDecimal(data.costing),
        selling: parseDecimal(data.selling),
    });
    return getProductById(prod.id);
}

async function updateProduct(id, data) {
    const prod = await Product.findByPk(id);
    if (!prod) return null;
    const upd = {};
    if (data.categoryId !== undefined) upd.categoryId = data.categoryId || null;
    if (data.code !== undefined) upd.code = data.code;
    if (data.name !== undefined) upd.name = data.name;
    if (data.description !== undefined) upd.description = data.description;
    if (data.size !== undefined) upd.size = data.size;
    if (data.mrp !== undefined) upd.mrp = parseDecimal(data.mrp);
    if (data.costing !== undefined) upd.costing = parseDecimal(data.costing);
    if (data.selling !== undefined) upd.selling = parseDecimal(data.selling);
    await prod.update(upd);
    return getProductById(id);
}

async function softDeleteProduct(id) {
    const prod = await Product.findByPk(id);
    if (!prod) return null;
    await prod.destroy();
    return prod;
}

function parseDecimal(v) {
    if (v === undefined || v === null) return 0;
    const n = parseFloat(v);
    return Number.isNaN(n) ? 0 : n;
}

async function getSummary() {
    const total = await Product.count();
    return { totalProducts: total };
}

module.exports = {
    listProducts,
    getProductById,
    createProduct,
    updateProduct,
    softDeleteProduct,
    getSummary,
};
