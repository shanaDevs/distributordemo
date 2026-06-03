const { sequelize } = require('../config/database');

async function up() {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS sequences (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(50) NOT NULL UNIQUE,
            current_value INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await sequelize.query(`
        INSERT IGNORE INTO sequences (name, current_value) VALUES ('user_code', 0), ('po_number', 0), ('grn_number', 0), ('sales_invoice', 0)
    `);
}

async function down() {
    await sequelize.query(`DROP TABLE IF EXISTS sequences`);
}

module.exports = { up, down };
