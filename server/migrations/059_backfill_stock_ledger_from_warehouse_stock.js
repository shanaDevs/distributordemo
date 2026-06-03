const { sequelize } = require('../config/database');

/**
 * Backfill stock_ledger from warehouse_stock so that "available" reflects current stock.
 * Inserts one IN row per (warehouse_id, product_id) with quantity from warehouse_stock.
 * Safe to run multiple times: we only insert where no IN backfill row exists yet (by checking
 * reference_type = 'WAREHOUSE_STOCK_BACKFILL' to avoid duplicates if run twice).
 */
async function up() {
    const [existing] = await sequelize.query(
        "SELECT 1 FROM stock_ledger WHERE reference_type = 'WAREHOUSE_STOCK_BACKFILL' LIMIT 1"
    );
    if (existing && existing.length > 0) {
        console.log('Stock ledger already backfilled from warehouse_stock, skipping.');
        return;
    }
    await sequelize.query(`
        INSERT INTO stock_ledger (warehouse_id, product_id, type, quantity, reference_type, reference_id, created_at)
        SELECT warehouse_id, product_id, 'IN', quantity, 'WAREHOUSE_STOCK_BACKFILL', NULL, NOW()
        FROM warehouse_stock
        WHERE quantity > 0
    `);
    console.log('Backfilled stock_ledger from warehouse_stock.');
}

async function down() {
    await sequelize.query(
        "DELETE FROM stock_ledger WHERE reference_type = 'WAREHOUSE_STOCK_BACKFILL'"
    );
}

module.exports = { up, down };
