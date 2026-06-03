const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const PayrollEntry = sequelize.define('PayrollEntry', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    refId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'ref_id',
        references: { model: 'refs', key: 'id' }
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'user_id',
        references: { model: 'users', key: 'id' }
    },
    type: {
        type: DataTypes.ENUM('ORDER_COMMISSION', 'COLLECTION_COMMISSION', 'BASE_SALARY', 'ALLOWANCE', 'DEDUCTION', 'ADVANCE'),
        allowNull: false
    },
    amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 0
    },
    status: {
        type: DataTypes.ENUM('PENDING', 'GRANTED', 'PAID'),
        allowNull: false,
        defaultValue: 'PENDING'
    },
    relatedId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'related_id'
    },
    relatedType: {
        type: DataTypes.STRING(50),
        allowNull: true,
        field: 'related_type'
    },
    month: {
        type: DataTypes.STRING(10),
        allowNull: true
    },
    jsonDetails: {
        type: DataTypes.JSON,
        allowNull: true,
        field: 'json_details'
    },
    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    }
}, {
    tableName: 'payroll_entries',
    underscored: true,
    timestamps: true
});

module.exports = PayrollEntry;
