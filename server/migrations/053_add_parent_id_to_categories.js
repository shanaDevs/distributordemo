const { sequelize } = require('../config/database');

async function up() {
    const [rows] = await sequelize.query(`
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'categories'
          AND COLUMN_NAME = 'parent_id'
        LIMIT 1
    `);
    if (rows.length === 0) {
        await sequelize.query(`
            ALTER TABLE categories
            ADD COLUMN parent_id INT NULL,
            ADD CONSTRAINT fk_categories_parent
                FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
        `);
    }
}

async function down() {
    await sequelize.query(`
        ALTER TABLE categories
        DROP FOREIGN KEY fk_categories_parent,
        DROP COLUMN parent_id
    `);
}

module.exports = { up, down };
