const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const SalesOrder = sequelize.define('SalesOrder', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    invoiceNo: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
        field: 'invoice_no'
    },
    doNumber: {
        type: DataTypes.STRING(100),
        allowNull: true,
        defaultValue: null,
        field: 'do_number',
        comment: 'Delivery order (DO) number for this invoice'
    },
    warehouseId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'warehouse_id',
        references: { model: 'warehouses', key: 'id' },
        onDelete: 'SET NULL'
    },
    customerId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'customer_id',
        references: { model: 'customers', key: 'id' },
        onDelete: 'SET NULL'
    },
    routeId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'route_id',
        references: { model: 'routes', key: 'id' },
        onDelete: 'SET NULL'
    },
    refId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'ref_id',
        references: { model: 'refs', key: 'id' },
        onDelete: 'SET NULL'
    },
    status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'PENDING'
    },
    paymentType: {
        type: DataTypes.STRING(20),
        allowNull: true,
        defaultValue: null,
        field: 'payment_type'
    },
    chequeNumber: {
        type: DataTypes.STRING(100),
        allowNull: true,
        defaultValue: null,
        field: 'cheque_number'
    },
    chequeDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        defaultValue: null,
        field: 'cheque_date'
    },
    bank: {
        type: DataTypes.STRING(100),
        allowNull: true,
        defaultValue: null
    },
    chequeStatus: {
        type: DataTypes.STRING(20),
        allowNull: true,
        defaultValue: null,
        field: 'cheque_status',
        comment: 'PENDING, CASHED, RETURNED'
    },
    loadingCode: {
        type: DataTypes.STRING(50),
        allowNull: true,
        defaultValue: null,
        field: 'loading_code',
        comment: 'Auto-generated loading batch code, e.g. LD0001'
    },
    paidAmount: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: true,
        defaultValue: null,
        field: 'paid_amount',
        comment: 'Amount paid immediately (for partial/mixed payments)'
    },
    creditAmount: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: true,
        defaultValue: null,
        field: 'credit_amount',
        comment: 'Amount remaining as credit (for partial/mixed payments)'
    },
    notes: {
        type: DataTypes.STRING(255),
        allowNull: true,
        defaultValue: null
    }
}, {
    tableName: 'sales_orders',
    timestamps: true
});

module.exports = SalesOrder;
