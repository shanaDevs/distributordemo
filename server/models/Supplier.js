const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Supplier = sequelize.define('Supplier', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    name: {
        type: DataTypes.STRING(200),
        allowNull: false
    },
    contactPerson: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'contact_person'
    },
    phone: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    email: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    address: {
        type: DataTypes.STRING(500),
        allowNull: true
    },
    category: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    defaultTaxInfo: {
        type: DataTypes.STRING(500),
        allowNull: true,
        field: 'default_tax_info'
    },
    terms: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    outstandingBalance: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 0,
        field: 'outstanding_balance',
    },
}, {
    tableName: 'suppliers',
    timestamps: true,
    paranoid: true
});

module.exports = Supplier;
