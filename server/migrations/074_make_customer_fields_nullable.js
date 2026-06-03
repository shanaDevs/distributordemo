const { sequelize } = require('../config/database');

async function up() {
    await sequelize.query(`
        ALTER TABLE customers 
        MODIFY COLUMN nic VARCHAR(20) NULL,
        MODIFY COLUMN mobile VARCHAR(20) NULL;
    `);
}

async function down() {
    await sequelize.query(`
        ALTER TABLE customers 
        MODIFY COLUMN nic VARCHAR(20) NOT NULL,
        MODIFY COLUMN mobile VARCHAR(20) NOT NULL;
    `);
}

module.exports = { up, down };