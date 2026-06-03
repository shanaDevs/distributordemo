const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Expense = sequelize.define('Expense', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    expenseCategoryId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'expense_category_id',
        references: { model: 'expense_categories', key: 'id' }
    },
    supplierId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'supplier_id',
        references: { model: 'suppliers', key: 'id' },
    },
    amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 0.00
    },
    expenseDate: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'expense_date'
    },
    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    paymentMethod: {
        type: DataTypes.STRING(50),
        allowNull: true,
        field: 'payment_method'
    },
    referenceNumber: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'reference_number'
    },
    sourceType: {
        type: DataTypes.STRING(30),
        allowNull: true,
        field: 'source_type',
    },
    sourceId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'source_id',
    },
    createdBy: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'created_by',
        references: { model: 'users', key: 'id' }
    }
}, {
    tableName: 'expenses',
    timestamps: true,
    paranoid: true
});

module.exports = Expense;
