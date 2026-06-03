const { sequelize } = require('../config/database');

async function up() {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS grn (
            id INT AUTO_INCREMENT PRIMARY KEY,
            grn_number VARCHAR(50) NOT NULL UNIQUE,
            purchase_order_id INT NULL,
            warehouse_id INT NOT NULL,
            status ENUM('Pending', 'Completed') NOT NULL DEFAULT 'Pending',
            grn_date DATE NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE SET NULL,
            FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE RESTRICT
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS grn_line_items (
            id INT AUTO_INCREMENT PRIMARY KEY,
            grn_id INT NOT NULL,
            product_id INT NOT NULL,
            ordered_quantity DECIMAL(15,4) NOT NULL DEFAULT 0,
            received_quantity DECIMAL(15,4) NOT NULL DEFAULT 0,
            unit_price DECIMAL(15,4) NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            deleted_at DATETIME NULL,
            FOREIGN KEY (grn_id) REFERENCES grn(id) ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
}

async function down() {
    await sequelize.query(`DROP TABLE IF EXISTS grn_line_items`);
    await sequelize.query(`DROP TABLE IF EXISTS grn`);
}

module.exports = { up, down };
