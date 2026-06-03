const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const GRN = sequelize.define('GRN', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    grnNumber: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
        field: 'grn_number'
    },
    purchaseOrderId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'purchase_order_id',
        references: { model: 'purchase_orders', key: 'id' },
        onDelete: 'SET NULL'
    },
    warehouseId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'warehouse_id',
        references: { model: 'warehouses', key: 'id' },
        onDelete: 'RESTRICT'
    },
    status: {
        type: DataTypes.ENUM('Pending', 'Completed'),
        allowNull: false,
        defaultValue: 'Pending'
    },
    grnDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: 'grn_date'
    }
}, {
    tableName: 'grn',
    timestamps: true,
    paranoid: true
});

module.exports = GRN;
