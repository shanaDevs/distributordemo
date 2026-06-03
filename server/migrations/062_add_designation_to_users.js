const { sequelize } = require('../config/database');

async function up() {
    try {
        await sequelize.query('ALTER TABLE users ADD COLUMN designation VARCHAR(100) NULL AFTER address');
    } catch (e) {
        if (e.original?.code !== 'ER_DUP_FIELDNAME' && e.code !== 'ER_DUP_FIELDNAME') throw e;
    }
}

async function down() {
    await sequelize.query('ALTER TABLE users DROP COLUMN designation');
}

module.exports = { up, down };
