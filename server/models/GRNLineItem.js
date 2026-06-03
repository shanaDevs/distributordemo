const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const GRNLineItem = sequelize.define('GRNLineItem', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    grnId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'grn_id',
        references: { model: 'grn', key: 'id' },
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
    receivedQuantity: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0,
        field: 'received_quantity'
    },
    unitPrice: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0,
        field: 'unit_price'
    },
    mrp: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: true,
        field: 'mrp'
    },
    costing: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: true,
        field: 'costing'
    },
    selling: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: true,
        field: 'selling'
    }
}, {
    tableName: 'grn_line_items',
    timestamps: true,
    paranoid: true
});

module.exports = GRNLineItem;
