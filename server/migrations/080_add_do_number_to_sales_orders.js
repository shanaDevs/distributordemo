'use strict';

/** @param {import('sequelize').QueryInterface} queryInterface */
async function up(queryInterface) {
    await queryInterface.sequelize.query(`
        ALTER TABLE sales_orders
            ADD COLUMN do_number VARCHAR(100) NULL AFTER invoice_no
    `);
}

/** @param {import('sequelize').QueryInterface} queryInterface */
async function down(queryInterface) {
    await queryInterface.sequelize.query(`
        ALTER TABLE sales_orders DROP COLUMN do_number
    `);
}

module.exports = { up, down };
