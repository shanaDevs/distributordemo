const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ROLES = ['super_admin', 'admin', 'user', 'ref'];

const ROLE_LEVELS = {
    super_admin: 100,
    admin: 50,
    user: 10,
    ref: 5,
};

const UserRole = sequelize.define('UserRole', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true,
        field: 'user_id',
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
    },
    role: {
        type: DataTypes.ENUM(...ROLES),
        allowNull: true,
        defaultValue: 'user',
        validate: { isIn: [ROLES] },
    },
    roleId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'role_id',
        references: { model: 'roles', key: 'id' },
        onDelete: 'SET NULL',
    },
}, {
    tableName: 'user_roles',
    timestamps: true,
    // paranoid omitted: user_roles may not have deleted_at until migration 044 is run
});

module.exports = { UserRole, ROLES, ROLE_LEVELS };
