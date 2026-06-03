const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Category = sequelize.define('Category', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    parentId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'parent_id',
        references: { model: 'categories', key: 'id' },
        onDelete: 'SET NULL'
    },
    name: {
        type: DataTypes.STRING(100),
        allowNull: false
    },
    code: {
        type: DataTypes.STRING(50),
        allowNull: true
    }
}, {
    tableName: 'categories',
    timestamps: true,
    paranoid: true
});

module.exports = Category;
