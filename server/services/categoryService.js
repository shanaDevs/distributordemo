const { Category } = require('../models');
const { Sequelize } = require('../config/database');

const ROOT_PARENT = { id: null, name: 'ROOT', code: 'ROOT' };

function withRootParent(data) {
    if (!data) return data;
    const json = data.toJSON ? data.toJSON() : data;
    if (json.parentId == null && !json.parent) json.parent = ROOT_PARENT;
    return json;
}

function withRootParentList(list) {
    return (list || []).map((c) => {
        const json = c.toJSON ? c.toJSON() : c;
        if (json.parentId == null && !json.parent) json.parent = ROOT_PARENT;
        return json;
    });
}

async function listCategories({ parentId } = {}) {
    const where = {};
    if (parentId !== undefined && parentId !== null && parentId !== '') {
        where.parentId = parentId === 'null' || parentId === '0' ? null : parentId;
    }
    const list = await Category.findAll({
        where,
        order: [['name', 'ASC']],
        include: [{ model: Category, as: 'parent', attributes: ['id', 'name', 'code'] }],
    });
    return withRootParentList(list);
}

async function getTree() {
    const all = await Category.findAll({
        order: [['name', 'ASC']],
        include: [{ model: Category, as: 'parent', attributes: ['id', 'name', 'code'] }],
    });
    const byId = new Map(all.map((c) => {
        const json = c.toJSON();
        if (json.parentId == null && !json.parent) json.parent = ROOT_PARENT;
        return [c.id, { ...json, children: [] }];
    }));
    const roots = [];
    for (const c of byId.values()) {
        if (!c.parentId) {
            roots.push(c);
        } else {
            const parent = byId.get(c.parentId);
            if (parent) parent.children.push(c);
            else roots.push(c);
        }
    }
    return roots;
}

async function getCategoryById(id) {
    const cat = await Category.findByPk(id, {
        include: [
            { model: Category, as: 'parent', attributes: ['id', 'name', 'code'] },
            { model: Category, as: 'children', attributes: ['id', 'name', 'code', 'parentId'] },
        ],
    });
    return cat ? withRootParent(cat) : null;
}

async function createCategory(data) {
    const parentId = data.parentId === 'ROOT' || data.parentId === '' || data.parentId === 0 ? null : (data.parentId || null);
    const cat = await Category.create({
        parentId,
        name: data.name,
        code: data.code || null,
    });
    return getCategoryById(cat.id);
}

async function updateCategory(id, data) {
    const cat = await Category.findByPk(id);
    if (!cat) return null;
    const parentId = data.parentId !== undefined
        ? (data.parentId === 'ROOT' || data.parentId === '' || data.parentId === 0 ? null : (data.parentId || null))
        : cat.parentId;
    await cat.update({
        parentId,
        name: data.name !== undefined ? data.name : cat.name,
        code: data.code !== undefined ? data.code : cat.code,
    });
    return getCategoryById(id);
}

async function softDeleteCategory(id) {
    const cat = await Category.findByPk(id);
    if (!cat) return null;
    await cat.destroy();
    return cat;
}

async function getSummary() {
    const total = await Category.count();
    return { totalCategories: total };
}

module.exports = {
    listCategories,
    getTree,
    getCategoryById,
    createCategory,
    updateCategory,
    softDeleteCategory,
    getSummary,
};
