const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Permission = sequelize.define('Permission', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    resource: {
        type: DataTypes.STRING(50),
        allowNull: false
    },
    action: {
        type: DataTypes.STRING(50),
        allowNull: false
    }
}, {
    tableName: 'permissions',
    timestamps: true,
    paranoid: true,
    indexes: [{ unique: true, fields: ['resource', 'action'] }]
});

module.exports = Permission;
