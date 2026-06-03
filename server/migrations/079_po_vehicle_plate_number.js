'use strict';

/** @param {import('sequelize').QueryInterface} queryInterface */
async function up(queryInterface) {
    await queryInterface.sequelize.query(`
        ALTER TABLE purchase_orders
            ADD COLUMN vehicle_plate_number VARCHAR(80) NULL AFTER driver_licence_no
    `);
}

/** @param {import('sequelize').QueryInterface} queryInterface */
async function down(queryInterface) {
    await queryInterface.sequelize.query(`
        ALTER TABLE purchase_orders DROP COLUMN vehicle_plate_number
    `);
}

module.exports = { up, down };
