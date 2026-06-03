const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const StockTransactionDetail = sequelize.define('StockTransactionDetail', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    stockTransactionId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'stock_transaction_id',
        references: { model: 'stock_transactions', key: 'id' },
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
    unitCost: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0,
        field: 'unit_cost'
    }
}, {
    tableName: 'stock_transaction_details',
    timestamps: true
});

module.exports = StockTransactionDetail;
