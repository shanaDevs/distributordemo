const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WarehouseStock = sequelize.define('WarehouseStock', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    warehouseId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'warehouse_id',
        references: { model: 'warehouses', key: 'id' },
        onDelete: 'CASCADE'
    },
    productId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'product_id',
        references: { model: 'products', key: 'id' },
        onDelete: 'CASCADE'
    },
    quantity: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0
    }
}, {
    tableName: 'warehouse_stock',
    timestamps: true,
    indexes: [{ unique: true, fields: ['warehouse_id', 'product_id'] }]
});

module.exports = WarehouseStock;
