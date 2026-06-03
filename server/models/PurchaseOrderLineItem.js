const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const PurchaseOrderLineItem = sequelize.define('PurchaseOrderLineItem', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    purchaseOrderId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'purchase_order_id',
        references: { model: 'purchase_orders', key: 'id' },
        onDelete: 'CASCADE'
    },
    productId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'product_id',
        references: { model: 'products', key: 'id' },
        onDelete: 'RESTRICT'
    },
    orderedQuantity: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0,
        field: 'ordered_quantity'
    },
    unitPrice: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0,
        field: 'unit_price'
    }
}, {
    tableName: 'purchase_order_line_items',
    timestamps: true,
    paranoid: true
});

module.exports = PurchaseOrderLineItem;
