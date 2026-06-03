const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Product = sequelize.define('Product', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    categoryId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'category_id',
        references: { model: 'categories', key: 'id' },
        onDelete: 'SET NULL'
    },
    code: {
        type: DataTypes.STRING(50),
        allowNull: false
    },
    name: {
        type: DataTypes.STRING(200),
        allowNull: false
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    size: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    mrp: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0
    },
    costing: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0
    },
    selling: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0
    }
}, {
    tableName: 'products',
    timestamps: true,
    paranoid: true
});

module.exports = Product;
