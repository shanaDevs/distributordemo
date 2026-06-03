'use strict';

/** @param {import('sequelize').QueryInterface} queryInterface */
async function up(queryInterface) {
    await queryInterface.sequelize.query(`
        ALTER TABLE suppliers
            MODIFY COLUMN phone VARCHAR(100) NULL
    `);
}

/** @param {import('sequelize').QueryInterface} queryInterface */
async function down(queryInterface) {
    await queryInterface.sequelize.query(`
        ALTER TABLE suppliers
            MODIFY COLUMN phone VARCHAR(30) NULL
    `);
}

module.exports = { up, down };
