const { sequelize } = require('../config/database');

async function up() {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS refs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(200) NOT NULL,
            mobile VARCHAR(20) NULL,
            email VARCHAR(100) NULL,
            address VARCHAR(500) NULL,
            notes TEXT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).catch((e) => {
        if (!e.message?.includes('already exists')) throw e;
    });
}

async function down() {
    await sequelize.query(`DROP TABLE IF EXISTS refs`).catch(() => {});
}

module.exports = { up, down };
