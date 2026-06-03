const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Ref = sequelize.define('Ref', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    name: {
        type: DataTypes.STRING(200),
        allowNull: false,
    },
    mobile: {
        type: DataTypes.STRING(20),
        allowNull: true,
    },
    email: {
        type: DataTypes.STRING(100),
        allowNull: true,
    },
    address: {
        type: DataTypes.STRING(500),
        allowNull: true,
    },
    notes: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
    warehouseId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: {
            model: 'warehouses',
            key: 'id',
        },
    },
}, {
    tableName: 'refs',
    timestamps: true,
});

module.exports = Ref;
