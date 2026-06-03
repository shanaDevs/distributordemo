'use strict';

const { sequelize } = require('../config/database');

async function addColumnIfNotExists(table, column, definition) {
    const [cols] = await sequelize.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
    `, { replacements: [table, column] });
    if (cols.length === 0) {
        await sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    }
}

module.exports = {
    async up() {
        await addColumnIfNotExists('sales_orders', 'payment_type', 'VARCHAR(20) NULL DEFAULT NULL');
        await addColumnIfNotExists('sales_orders', 'cheque_number', 'VARCHAR(100) NULL DEFAULT NULL');
        await addColumnIfNotExists('sales_orders', 'cheque_date', 'DATE NULL DEFAULT NULL');
    },

    async down() {
        await sequelize.query(`ALTER TABLE sales_orders DROP COLUMN IF EXISTS payment_type`).catch(() => {});
        await sequelize.query(`ALTER TABLE sales_orders DROP COLUMN IF EXISTS cheque_number`).catch(() => {});
        await sequelize.query(`ALTER TABLE sales_orders DROP COLUMN IF EXISTS cheque_date`).catch(() => {});
    },
};

