const { sequelize } = require('../config/database');

async function up() {
    await sequelize.query(`ALTER TABLE user_roles ADD COLUMN role_id INT NULL AFTER user_id`).catch(e => { if (e.original?.code !== 'ER_DUP_FIELDNAME') throw e; });
    await sequelize.query(`ALTER TABLE user_roles ADD COLUMN deleted_at DATETIME NULL AFTER updated_at`).catch(e => { if (e.original?.code !== 'ER_DUP_FIELDNAME') throw e; });
    try {
        await sequelize.query(`ALTER TABLE user_roles ADD CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL`);
    } catch (e) {
        if (e.original?.code !== 'ER_DUP_KEY_NAME' && e.original?.code !== 'ER_FK_DUP_NAME') throw e;
    }
}

async function down() {
    await sequelize.query(`ALTER TABLE user_roles DROP FOREIGN KEY fk_user_roles_role`).catch(() => {});
    await sequelize.query(`ALTER TABLE user_roles DROP COLUMN role_id`).catch(() => {});
    await sequelize.query(`ALTER TABLE user_roles DROP COLUMN deleted_at`).catch(() => {});
}

module.exports = { up, down };
