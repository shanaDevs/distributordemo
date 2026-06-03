const { sequelize } = require('../config/database');

async function up() {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS stock_ledger (
            id INT AUTO_INCREMENT PRIMARY KEY,
            warehouse_id INT NOT NULL,
            product_id INT NOT NULL,
            type VARCHAR(20) NOT NULL COMMENT 'IN, ALLOCATED, SOLD',
            quantity DECIMAL(15,4) NOT NULL COMMENT 'Positive for IN/release, negative for ALLOCATED/SOLD',
            reference_type VARCHAR(50) NULL COMMENT 'GRN, SALES_ORDER',
            reference_id INT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_warehouse_product (warehouse_id, product_id),
            INDEX idx_reference (reference_type, reference_id),
            FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE RESTRICT,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
}

async function down() {
    await sequelize.query(`DROP TABLE IF EXISTS stock_ledger`);
}

module.exports = { up, down };
