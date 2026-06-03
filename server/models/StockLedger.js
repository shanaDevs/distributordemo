const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const StockLedger = sequelize.define('StockLedger', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    warehouseId: { type: DataTypes.INTEGER, allowNull: false, field: 'warehouse_id', references: { model: 'warehouses', key: 'id' }, onDelete: 'RESTRICT' },
    productId: { type: DataTypes.INTEGER, allowNull: false, field: 'product_id', references: { model: 'products', key: 'id' }, onDelete: 'RESTRICT' },
    type: { type: DataTypes.STRING(20), allowNull: false },
    quantity: { type: DataTypes.DECIMAL(15, 4), allowNull: false },
    referenceType: { type: DataTypes.STRING(50), allowNull: true, field: 'reference_type' },
    referenceId: { type: DataTypes.INTEGER, allowNull: true, field: 'reference_id' }
}, { tableName: 'stock_ledger', timestamps: true, updatedAt: false });

module.exports = StockLedger;
