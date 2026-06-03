const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const StockTransaction = sequelize.define('StockTransaction', {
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
        onDelete: 'RESTRICT'
    },
    referenceType: {
        type: DataTypes.STRING(50),
        allowNull: false,
        field: 'reference_type'
    },
    referenceId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'reference_id'
    },
    transactionDate: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'transaction_date'
    }
}, {
    tableName: 'stock_transactions',
    timestamps: true
});

module.exports = StockTransaction;
