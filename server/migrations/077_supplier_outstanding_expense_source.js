'use strict';

/** @param {import('sequelize').QueryInterface} queryInterface */
async function up(queryInterface) {
    await queryInterface.sequelize.query(`
        ALTER TABLE suppliers
            ADD COLUMN outstanding_balance DECIMAL(15, 2) NOT NULL DEFAULT 0 AFTER terms
    `);
    await queryInterface.sequelize.query(`
        ALTER TABLE expenses
            ADD COLUMN supplier_id INT NULL AFTER expense_category_id,
            ADD COLUMN source_type VARCHAR(30) NULL AFTER reference_number,
            ADD COLUMN source_id INT NULL AFTER source_type,
            ADD CONSTRAINT fk_expenses_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
    `);
}

/** @param {import('sequelize').QueryInterface} queryInterface */
async function down(queryInterface) {
    await queryInterface.sequelize.query(`
        ALTER TABLE expenses DROP FOREIGN KEY fk_expenses_supplier
    `).catch(() => {});
    await queryInterface.sequelize.query(`
        ALTER TABLE expenses
            DROP COLUMN supplier_id,
            DROP COLUMN source_type,
            DROP COLUMN source_id
    `);
    await queryInterface.sequelize.query(`
        ALTER TABLE suppliers DROP COLUMN outstanding_balance
    `);
}

module.exports = { up, down };
