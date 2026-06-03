const { sequelize } = require('../config/database');

async function up() {
    try {
        await sequelize.query(`
            ALTER TABLE purchase_orders
            ADD COLUMN is_grn_created TINYINT(1) NOT NULL DEFAULT 0
            AFTER status
        `);
    } catch (e) {
        if (e.original?.code !== 'ER_DUP_FIELDNAME' && e.code !== 'ER_DUP_FIELDNAME') throw e;
        // Column already exists — skip
    }
}

async function down() {
    await sequelize.query(`
        ALTER TABLE purchase_orders DROP COLUMN is_grn_created
    `);
}

module.exports = { up, down };
