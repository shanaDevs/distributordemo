const { sequelize } = require('../config/database');

async function up() {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS sales_orders (
            id INT AUTO_INCREMENT PRIMARY KEY,
            invoice_no VARCHAR(50) NOT NULL UNIQUE,
            warehouse_id INT NOT NULL,
            customer_id INT NULL,
            route_id INT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING, CONFIRMED, REVOKED',
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE RESTRICT,
            FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
            FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS sales_order_lines (
            id INT AUTO_INCREMENT PRIMARY KEY,
            sales_order_id INT NOT NULL,
            product_id INT NOT NULL,
            quantity DECIMAL(15,4) NOT NULL,
            unit_price DECIMAL(15,4) NOT NULL DEFAULT 0,
            stock_ledger_id INT NULL COMMENT 'Ledger row for this allocation (ALLOCATED -> SOLD or revoke)',
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id) ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
            FOREIGN KEY (stock_ledger_id) REFERENCES stock_ledger(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await sequelize.query(`
        INSERT IGNORE INTO sequences (name, current_value) VALUES ('sales_invoice', 0)
    `);
}

async function down() {
    await sequelize.query(`DROP TABLE IF EXISTS sales_order_lines`);
    await sequelize.query(`DROP TABLE IF EXISTS sales_orders`);
}

module.exports = { up, down };
