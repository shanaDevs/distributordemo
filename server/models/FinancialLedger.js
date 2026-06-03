const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const FinancialLedger = sequelize.define('FinancialLedger', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    date: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    },
    type: {
        type: DataTypes.STRING(20),
        allowNull: false // INVOICE, PAYMENT, RETURN
    },
    referenceId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'reference_id'
    },
    referenceNo: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'reference_no'
    },
    customerId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'customer_id',
        references: { model: 'customers', key: 'id' }
    },
    refId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'ref_id',
        references: { model: 'refs', key: 'id' }
    },
    routeId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'route_id',
        references: { model: 'routes', key: 'id' }
    },
    debit: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0
    },
    credit: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0
    },
    balance: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0
    },
    description: {
        type: DataTypes.STRING(255),
        allowNull: true
    }
}, {
    tableName: 'financial_ledger',
    underscored: true,
    timestamps: true
});

module.exports = FinancialLedger;
