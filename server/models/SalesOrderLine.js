const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const SalesOrderLine = sequelize.define('SalesOrderLine', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    salesOrderId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'sales_order_id',
        references: { model: 'sales_orders', key: 'id' },
        onDelete: 'CASCADE'
    },
    productId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'product_id',
        references: { model: 'products', key: 'id' },
        onDelete: 'RESTRICT'
    },
    quantity: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false
    },
    unitPrice: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0,
        field: 'unit_price'
    },
    stockLedgerId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'stock_ledger_id',
        references: { model: 'stock_ledger', key: 'id' },
        onDelete: 'SET NULL'
    }
}, {
    tableName: 'sales_order_lines',
    timestamps: true
});

module.exports = SalesOrderLine;
