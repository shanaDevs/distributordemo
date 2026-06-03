const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const PayrollAdvance = sequelize.define('PayrollAdvance', {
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
    amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false
    },
    status: {
        type: DataTypes.ENUM('PENDING', 'APPROVED', 'REJECTED', 'DEDUCTED'),
        allowNull: false,
        defaultValue: 'PENDING'
    },
    reason: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    date: {
        type: DataTypes.DATEONLY,
        allowNull: true
    }
}, {
    tableName: 'payroll_advances',
    underscored: true,
    timestamps: true
});

module.exports = PayrollAdvance;
