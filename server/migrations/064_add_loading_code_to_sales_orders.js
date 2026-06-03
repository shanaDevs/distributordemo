const { sequelize } = require('../config/database');

async function up() {
    // Add loading_code column to sales_orders
    await sequelize.query(`
        ALTER TABLE sales_orders
        ADD COLUMN IF NOT EXISTS loading_code VARCHAR(50) NULL DEFAULT NULL COMMENT 'Auto-generated loading batch code (e.g. LD0001)'
    `).catch(async () => {
        // MySQL < 8 doesn't support IF NOT EXISTS in ALTER TABLE
        // Check if column exists first
        const [cols] = await sequelize.query(`
            SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_orders' AND COLUMN_NAME = 'loading_code'
        `);
        if (cols.length === 0) {
            await sequelize.query(`
                ALTER TABLE sales_orders
                ADD COLUMN loading_code VARCHAR(50) NULL DEFAULT NULL COMMENT 'Auto-generated loading batch code (e.g. LD0001)'
            `);
        }
    });

    // Add index for filtering by loading_code
    await sequelize.query(`
        CREATE INDEX IF NOT EXISTS idx_sales_orders_loading_code ON sales_orders(loading_code)
    `).catch(async () => {
        const [idxs] = await sequelize.query(`
            SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_orders' AND INDEX_NAME = 'idx_sales_orders_loading_code'
        `);
        if (idxs.length === 0) {
            await sequelize.query(`
                CREATE INDEX idx_sales_orders_loading_code ON sales_orders(loading_code)
            `);
        }
    });

    // Insert loading_batch sequence
    await sequelize.query(`
        INSERT IGNORE INTO sequences (name, current_value) VALUES ('loading_batch', 0)
    `);
}

async function down() {
    await sequelize.query(`ALTER TABLE sales_orders DROP INDEX IF EXISTS idx_sales_orders_loading_code`).catch(() => {});
    await sequelize.query(`ALTER TABLE sales_orders DROP COLUMN IF EXISTS loading_code`).catch(() => {});
    await sequelize.query(`DELETE FROM sequences WHERE name = 'loading_batch'`).catch(() => {});
}

module.exports = { up, down };
