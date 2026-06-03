const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const RefPayment = sequelize.define('RefPayment', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    salesOrderId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'sales_order_id',
        references: { model: 'sales_orders', key: 'id' }
    },
    amount: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0
    },
    paymentType: {
        type: DataTypes.STRING(20),
        allowNull: false,
        field: 'payment_type'
    },
    chequeNumber: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'cheque_number'
    },
    chequeDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: 'cheque_date'
    },
    bank: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    notes: {
        type: DataTypes.STRING(255),
        allowNull: true
    },
    status: {
        type: DataTypes.STRING(20),
        allowNull: true,
        defaultValue: null,
        comment: 'PENDING, CASHED, RETURNED'
    }
}, {
    tableName: 'ref_payments',
    underscored: true,
    timestamps: true
});

module.exports = RefPayment;
