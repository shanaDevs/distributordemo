const { sequelize } = require('../config/database');
const { StockLedger } = require('../models');

async function getAvailable(warehouseId, productId, transaction) {
    const t = transaction || null;
    const [rows] = await sequelize.query(
        'SELECT COALESCE(SUM(quantity), 0) AS available FROM stock_ledger WHERE warehouse_id = ? AND product_id = ?',
        { replacements: [warehouseId, productId], transaction: t }
    );
    const available = Number(rows[0]?.available ?? 0);
    return Math.max(0, available);
}

async function getAvailableBatch(warehouseId, productIds, transaction) {
    const t = transaction || null;
    if (!productIds || productIds.length === 0) return {};
    const [rows] = await sequelize.query(
        'SELECT product_id AS productId, COALESCE(SUM(quantity), 0) AS available FROM stock_ledger WHERE warehouse_id = ? AND product_id IN (?) GROUP BY product_id',
        { replacements: [warehouseId, productIds], transaction: t }
    );
    const map = {};
    productIds.forEach(function(id) { map[id] = 0; });
    rows.forEach(function(r) {
        map[r.productId] = Math.max(0, Number(r.available ?? 0));
    });
    return map;
}

async function addEntry(payload, transaction) {
    const t = transaction || null;
    const entry = await StockLedger.create({
        warehouseId: payload.warehouseId,
        productId: payload.productId,
        type: payload.type,
        quantity: payload.quantity,
        referenceType: payload.referenceType || null,
        referenceId: payload.referenceId || null
    }, { transaction: t });
    return entry;
}

module.exports = { getAvailable, getAvailableBatch, addEntry };
