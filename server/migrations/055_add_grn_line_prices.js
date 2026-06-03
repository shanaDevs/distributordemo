const { sequelize } = require('../config/database');

async function columnExists(table, column) {
    const [rows] = await sequelize.query(
        `SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        { replacements: [table, column] }
    );
    return rows.length > 0;
}

async function up() {
    const table = 'grn_line_items';
    if (!(await columnExists(table, 'mrp'))) {
        await sequelize.query(`ALTER TABLE grn_line_items ADD COLUMN mrp DECIMAL(15,4) NULL AFTER unit_price`);
    }
    if (!(await columnExists(table, 'costing'))) {
        await sequelize.query(`ALTER TABLE grn_line_items ADD COLUMN costing DECIMAL(15,4) NULL AFTER mrp`);
    }
    if (!(await columnExists(table, 'selling'))) {
        await sequelize.query(`ALTER TABLE grn_line_items ADD COLUMN selling DECIMAL(15,4) NULL AFTER costing`);
    }
}

async function down() {
    const table = 'grn_line_items';
    if (await columnExists(table, 'selling')) {
        await sequelize.query(`ALTER TABLE grn_line_items DROP COLUMN selling`);
    }
    if (await columnExists(table, 'costing')) {
        await sequelize.query(`ALTER TABLE grn_line_items DROP COLUMN costing`);
    }
    if (await columnExists(table, 'mrp')) {
        await sequelize.query(`ALTER TABLE grn_line_items DROP COLUMN mrp`);
    }
}

module.exports = { up, down };
