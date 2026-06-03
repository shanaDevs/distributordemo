const { sequelize } = require('../config/database');

async function up() {
    // Check if column exists
    const [cols] = await sequelize.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'refs' AND COLUMN_NAME = 'warehouse_id'
    `).catch(() => [[], null]);

    if (cols.length === 0) {
        await sequelize.query(`
            ALTER TABLE refs
            ADD COLUMN warehouse_id INT NULL,
            ADD FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE SET NULL
        `).catch((e) => {
            if (!e.message?.includes('Duplicate')) throw e;
        });
    }
}

async function down() {
    await sequelize.query(`ALTER TABLE refs DROP COLUMN IF EXISTS warehouse_id`).catch(() => {});
}

module.exports = { up, down };
