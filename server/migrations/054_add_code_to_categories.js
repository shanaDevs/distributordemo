const { sequelize } = require('../config/database');

async function up() {
    const [rows] = await sequelize.query(`
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'categories'
          AND COLUMN_NAME = 'code'
        LIMIT 1
    `);
    if (rows.length === 0) {
        await sequelize.query(`
            ALTER TABLE categories
            ADD COLUMN code VARCHAR(50) NULL AFTER name
        `);
    }
}

async function down() {
    await sequelize.query(`
        ALTER TABLE categories DROP COLUMN code
    `);
}

module.exports = { up, down };
