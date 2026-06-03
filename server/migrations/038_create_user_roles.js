const { sequelize } = require('../config/database');

const createUserRolesTable = async () => {
    try {
        await sequelize.query(`
            CREATE TABLE IF NOT EXISTS user_roles (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL UNIQUE,
                role ENUM('super_admin', 'admin', 'user') NOT NULL DEFAULT 'user',
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        console.log('✅ user_roles table created');
    } catch (error) {
        if (error.original?.code === 'ER_TABLE_EXISTS_ERROR') {
            console.log('ℹ️  user_roles table already exists');
        } else {
            console.error('❌ Error creating user_roles table:', error.message);
            throw error;
        }
    }
};

module.exports = createUserRolesTable;
