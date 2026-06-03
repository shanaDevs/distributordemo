const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Customer = sequelize.define('Customer', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    name: {
        type: DataTypes.STRING(200),
        allowNull: false
    },
    nic: {
        type: DataTypes.STRING(20),
        allowNull: true
    },
    mobile: {
        type: DataTypes.STRING(20),
        allowNull: true
    },
    address: {
        type: DataTypes.STRING(500),
        allowNull: true
    },
    routeId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'route_id'
    },
    refId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'ref_id'
    }
}, {
    tableName: 'customers',
    timestamps: true
});

module.exports = Customer;
