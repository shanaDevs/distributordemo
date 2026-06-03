const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CementDailySummary = sequelize.define('CementDailySummary', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    reportDate: { type: DataTypes.STRING(50), allowNull: true, field: 'report_date' },
    customerName: { type: DataTypes.STRING(200), allowNull: false, field: 'customer_name' },
    billNo: { type: DataTypes.STRING(50), allowNull: true, field: 'bill_no' },
    totalQty: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0, field: 'total_qty' },
    bagPrice: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0, field: 'bag_price' },
    totalAmount: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0, field: 'total_amount' },
    receivedAmount: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0, field: 'received_amount' },
    balance: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0, field: 'balance' },
    salesRep: { type: DataTypes.STRING(100), allowNull: true, field: 'sales_rep' },
    importBatch: { type: DataTypes.STRING(200), allowNull: true, field: 'import_batch' },
    dueDaysLabel: { type: DataTypes.STRING(50), allowNull: true, field: 'due_days_label' },
}, {
    tableName: 'cement_daily_summary',
    timestamps: true,
    underscored: true,
});

module.exports = CementDailySummary;
