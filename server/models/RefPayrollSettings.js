const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const RefPayrollSettings = sequelize.define('RefPayrollSettings', {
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
    },
    dependentCommissions: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: [],
        field: 'dependent_commissions'
    }
}, {
    tableName: 'ref_payroll_settings',
    underscored: true,
    timestamps: true
});

module.exports = RefPayrollSettings;
