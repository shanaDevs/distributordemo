const { sequelize } = require('../config/database');

async function up() {
    const run = async (sql) => {
        try { await sequelize.query(sql); } catch (e) {
            if (e.original?.code !== 'ER_DUP_FIELDNAME') throw e;
        }
    };
    await run(`ALTER TABLE users ADD COLUMN address VARCHAR(500) NULL AFTER mobile`);
    await run(`ALTER TABLE users ADD COLUMN status ENUM('Active', 'Deactive') NOT NULL DEFAULT 'Active' AFTER address`);
    await run(`ALTER TABLE users ADD COLUMN user_code VARCHAR(20) NULL UNIQUE AFTER status`);
    await run(`ALTER TABLE users ADD COLUMN deleted_at DATETIME NULL AFTER updated_at`);
}

async function down() {
    const q = (sql) => sequelize.query(sql);
    await q(`ALTER TABLE users DROP COLUMN address`);
    await q(`ALTER TABLE users DROP COLUMN status`);
    await q(`ALTER TABLE users DROP COLUMN user_code`);
    await q(`ALTER TABLE users DROP COLUMN deleted_at`);
}

module.exports = { up, down };
