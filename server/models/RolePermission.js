const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const RolePermission = sequelize.define('RolePermission', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    roleId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'role_id',
        references: { model: 'roles', key: 'id' },
        onDelete: 'CASCADE'
    },
    permissionId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'permission_id',
        references: { model: 'permissions', key: 'id' },
        onDelete: 'CASCADE'
    }
}, {
    tableName: 'role_permissions',
    timestamps: true,
    paranoid: true,
    indexes: [{ unique: true, fields: ['role_id', 'permission_id'] }]
});

module.exports = RolePermission;
