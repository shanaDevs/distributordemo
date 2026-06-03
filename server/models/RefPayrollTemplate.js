const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const RefPayrollTemplate = sequelize.define('RefPayrollTemplate', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    name: {
        type: DataTypes.STRING(100),
        allowNull: false
    },
    designation: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    baseSalary: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
        defaultValue: 0,
        field: 'base_salary'
    },
    orderCommissionRate: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
        defaultValue: 2.0,
        field: 'order_commission_rate'
    },
    collectionCommissionRate: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
        defaultValue: 100.0,
        field: 'collection_commission_rate'
    },
    collectionThreshold: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
        defaultValue: 100000.0,
        field: 'collection_threshold'
    },
    allowances: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: []
    },
    deductions: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: []
    }
}, {
    tableName: 'ref_payroll_templates',
    underscored: true,
    timestamps: true
});

module.exports = RefPayrollTemplate;
