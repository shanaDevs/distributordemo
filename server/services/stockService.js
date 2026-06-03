const { StockTransaction, StockTransactionDetail, WarehouseStock, Warehouse, Product, StockLedger } = require('../models');
const { sequelize } = require('../config/database');

async function listTransactions({ page = 1, limit = 20, warehouseId } = {}) {
    const where = {};
    if (warehouseId) where.warehouseId = warehouseId;
    const offset = (page - 1) * limit;
    const { count, rows } = await StockTransaction.findAndCountAll({
        where,
        limit,
        offset,
        include: [{ model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] }],
        order: [['transactionDate', 'DESC']],
    });
    return { items: rows, total: count, page, limit, totalPages: Math.ceil(count / limit) };
}

async function listAvailability({ page = 1, limit = 20, warehouseId } = {}) {
    const limitVal = parseInt(limit, 10) || 20;
    const offset = (page - 1) * limitVal;
    const warehouseFilter = warehouseId ? 'AND ws.warehouse_id = :warehouseId' : '';
    const replacements = { limit: limitVal, offset, ...(warehouseId ? { warehouseId } : {}) };

    const [rows] = await sequelize.query(`
        SELECT
            ws.id,
            ws.warehouse_id AS warehouseId,
            ws.product_id AS productId,
            GREATEST(0, COALESCE(sl_sum.available, 0)) AS quantity,
            w.id AS w_id, w.code AS w_code, w.name AS w_name,
            p.id AS p_id, p.code AS p_code, p.name AS p_name, p.costing AS p_costing
        FROM warehouse_stock ws
        JOIN warehouses w ON w.id = ws.warehouse_id
        JOIN products p ON p.id = ws.product_id AND p.deleted_at IS NULL
        LEFT JOIN (
            SELECT warehouse_id, product_id, SUM(quantity) AS available
            FROM stock_ledger
            GROUP BY warehouse_id, product_id
        ) sl_sum ON sl_sum.warehouse_id = ws.warehouse_id AND sl_sum.product_id = ws.product_id
        WHERE 1=1 ${warehouseFilter}
        ORDER BY p.name ASC
        LIMIT :limit OFFSET :offset
    `, { replacements });

    const [countRows] = await sequelize.query(`
        SELECT COUNT(*) AS total
        FROM warehouse_stock ws
        JOIN products p ON p.id = ws.product_id AND p.deleted_at IS NULL
        WHERE 1=1 ${warehouseFilter}
    `, { replacements: warehouseId ? { warehouseId } : {} });
    const countRow = countRows[0];

    const total = Number(countRow?.total ?? 0);
    const items = rows.map((r) => ({
        id: r.id,
        warehouseId: r.warehouseId,
        productId: r.productId,
        quantity: Number(r.quantity),
        warehouse: { id: r.w_id, code: r.w_code, name: r.w_name },
        product: { id: r.p_id, code: r.p_code, name: r.p_name, costing: String(r.p_costing ?? '0') },
    }));
    return { items, total, page, limit: limitVal, totalPages: Math.ceil(total / limitVal) };
}

async function getLedger({ page = 1, limit = 20, warehouseId, productId } = {}) {
    const where = {};
    if (warehouseId) where.warehouseId = warehouseId;
    if (productId) where.productId = productId;
    
    const { count, rows } = await StockLedger.findAndCountAll({
        where,
        limit: limit ? parseInt(limit, 10) : 20,
        offset: (page - 1) * (limit ? parseInt(limit, 10) : 20),
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: Product, as: 'product', attributes: ['id', 'code', 'name'] }
        ],
        order: [['createdAt', 'DESC']],
    });
    return { items: rows, total: count, page, limit, totalPages: Math.ceil(count / limit) };
}

async function getTransactionById(id) {
    return StockTransaction.findByPk(id, {
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: StockTransactionDetail, as: 'details', include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name'] }] },
        ],
    });
}

async function getTotalStockValue() {
    const [rows] = await sequelize.query(`
        SELECT COALESCE(SUM(
            GREATEST(0, COALESCE(sl_sum.available, 0)) * COALESCE(p.costing, 0)
        ), 0) AS total_value
        FROM warehouse_stock ws
        JOIN products p ON p.id = ws.product_id AND p.deleted_at IS NULL
        LEFT JOIN (
            SELECT warehouse_id, product_id, SUM(quantity) AS available
            FROM stock_ledger
            GROUP BY warehouse_id, product_id
        ) sl_sum ON sl_sum.warehouse_id = ws.warehouse_id AND sl_sum.product_id = ws.product_id
    `);
    const total = (rows && rows[0] && parseFloat(rows[0].total_value)) || 0;
    return { totalStockValue: total };
}

async function getSummary() {
    const { totalStockValue } = await getTotalStockValue();
    const transactionCount = await StockTransaction.count();
    return { totalStockValue, transactionCount };
}

/**
 * Clear all stock: zero warehouse_stock, delete stock_ledger, and delete
 * stock_transaction_details + stock_transactions. Uses raw SQL to avoid
 * Sequelize "Missing where" assertion on bulk update/destroy.
 */
async function clearAllStock() {
    const t = await sequelize.transaction();
    try {
        await sequelize.query('DELETE FROM stock_transaction_details', { transaction: t });
        await sequelize.query('DELETE FROM stock_transactions', { transaction: t });
        await sequelize.query('DELETE FROM stock_ledger', { transaction: t });
        await sequelize.query('UPDATE warehouse_stock SET quantity = 0', { transaction: t });
        await t.commit();
        return { cleared: true };
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

module.exports = {
    listTransactions,
    getTransactionById,
    getTotalStockValue,
    getSummary,
    clearAllStock,
    listAvailability,
    getLedger,
};
