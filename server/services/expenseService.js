const { Expense, ExpenseCategory, User, Supplier } = require('../models');
const { Sequelize } = require('../config/database');

const ROOT_PARENT = { id: null, name: 'ROOT' };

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

// Category Services
async function listCategories({ parentId } = {}) {
    const where = {};
    if (parentId !== undefined && parentId !== null && parentId !== '') {
        where.parentId = parentId === 'null' || parentId === '0' ? null : parentId;
    }
    const list = await ExpenseCategory.findAll({
        where,
        order: [['name', 'ASC']],
        include: [{ model: ExpenseCategory, as: 'parent', attributes: ['id', 'name'] }],
    });
    return withRootParentList(list);
}

async function getCategoryTree() {
    const all = await ExpenseCategory.findAll({
        order: [['name', 'ASC']],
        include: [{ model: ExpenseCategory, as: 'parent', attributes: ['id', 'name'] }],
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
    const cat = await ExpenseCategory.findByPk(id, {
        include: [
            { model: ExpenseCategory, as: 'parent', attributes: ['id', 'name'] },
            { model: ExpenseCategory, as: 'children', attributes: ['id', 'name', 'parentId'] },
        ],
    });
    return cat ? withRootParent(cat) : null;
}

async function createCategory(data) {
    const parentId = data.parentId === 'ROOT' || data.parentId === '' || data.parentId === 0 ? null : (data.parentId || null);
    const cat = await ExpenseCategory.create({
        parentId,
        name: data.name,
        description: data.description || null,
    });
    return getCategoryById(cat.id);
}

async function updateCategory(id, data) {
    const cat = await ExpenseCategory.findByPk(id);
    if (!cat) return null;
    const parentId = data.parentId !== undefined
        ? (data.parentId === 'ROOT' || data.parentId === '' || data.parentId === 0 ? null : (data.parentId || null))
        : cat.parentId;
    await cat.update({
        parentId,
        name: data.name !== undefined ? data.name : cat.name,
        description: data.description !== undefined ? data.description : cat.description,
    });
    return getCategoryById(id);
}

async function deleteCategory(id) {
    const cat = await ExpenseCategory.findByPk(id);
    if (!cat) return null;
    // Check if it has expenses or children
    const expensesCount = await Expense.count({ where: { expenseCategoryId: id } });
    const childrenCount = await ExpenseCategory.count({ where: { parentId: id } });
    if (expensesCount > 0 || childrenCount > 0) {
        throw new Error('Cannot delete category that has sub-categories or expenses');
    }
    await cat.destroy();
    return cat;
}

// Expense Services
async function listExpenses(filters = {}) {
    const where = {};
    if (filters.categoryId) where.expenseCategoryId = filters.categoryId;
    if (filters.startDate || filters.endDate) {
        where.expenseDate = {};
        if (filters.startDate) {
            const start = new Date(filters.startDate);
            start.setHours(0, 0, 0, 0);
            where.expenseDate[Sequelize.Op.gte] = start;
        }
        if (filters.endDate) {
            const end = new Date(filters.endDate);
            end.setHours(23, 59, 59, 999);
            where.expenseDate[Sequelize.Op.lte] = end;
        }
    }

    const page = Math.max(1, Number(filters.page) || 1);
    const limitVal = Math.max(1, Number(filters.limit) || 25);
    const { count, rows } = await Expense.findAndCountAll({
        where,
        order: [['expenseDate', 'DESC'], ['createdAt', 'DESC']],
        limit: limitVal,
        offset: (page - 1) * limitVal,
        include: [
            { model: ExpenseCategory, as: 'category', attributes: ['id', 'name'] },
            { model: User, as: 'creator', attributes: ['id', 'name'] },
            { model: Supplier, as: 'supplier', attributes: ['id', 'name'] },
        ],
    });

    return {
        items: rows,
        total: count,
        page,
        limit: limitVal,
        totalPages: Math.ceil(count / limitVal) || 1,
    };
}

async function createExpense(data) {
    const expense = await Expense.create({
        expenseCategoryId: data.categoryId,
        amount: data.amount,
        expenseDate: data.expenseDate || new Date(),
        notes: data.notes || null,
        paymentMethod: data.paymentMethod || 'Cash',
        referenceNumber: data.referenceNumber || null,
        createdBy: data.userId || null
    });
    return await Expense.findByPk(expense.id, {
        include: [
            { model: ExpenseCategory, as: 'category', attributes: ['id', 'name'] },
            { model: User, as: 'creator', attributes: ['id', 'name'] }
        ]
    });
}

async function updateExpense(id, data) {
    const expense = await Expense.findByPk(id);
    if (!expense) return null;
    await expense.update({
        expenseCategoryId: data.categoryId !== undefined ? data.categoryId : expense.expenseCategoryId,
        amount: data.amount !== undefined ? data.amount : expense.amount,
        expenseDate: data.expenseDate !== undefined ? data.expenseDate : expense.expenseDate,
        notes: data.notes !== undefined ? data.notes : expense.notes,
        paymentMethod: data.paymentMethod !== undefined ? data.paymentMethod : expense.paymentMethod,
        referenceNumber: data.referenceNumber !== undefined ? data.referenceNumber : expense.referenceNumber
    });
    return await Expense.findByPk(id, {
        include: [
            { model: ExpenseCategory, as: 'category', attributes: ['id', 'name'] },
            { model: User, as: 'creator', attributes: ['id', 'name'] }
        ]
    });
}

async function deleteExpense(id) {
    const expense = await Expense.findByPk(id);
    if (!expense) return null;
    await expense.destroy();
    return expense;
}

module.exports = {
    listCategories,
    getCategoryTree,
    getCategoryById,
    createCategory,
    updateCategory,
    deleteCategory,
    listExpenses,
    createExpense,
    updateExpense,
    deleteExpense
};
