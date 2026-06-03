const { sequelize } = require('../config/database');

async function up() {
    try {
        await sequelize.query(`
            ALTER TABLE suppliers
            ADD COLUMN category VARCHAR(100) NULL AFTER address,
            ADD COLUMN default_tax_info VARCHAR(500) NULL AFTER category,
            ADD COLUMN terms TEXT NULL AFTER default_tax_info
        `);
    } catch (e) {
        if (e.original?.code !== 'ER_DUP_FIELDNAME' && e.code !== 'ER_DUP_FIELDNAME') throw e;
        // Columns already exist — skip
    }
}

async function down() {
    await sequelize.query(`
        ALTER TABLE suppliers
        DROP COLUMN category,
        DROP COLUMN default_tax_info,
        DROP COLUMN terms
    `);
}

module.exports = { up, down };
