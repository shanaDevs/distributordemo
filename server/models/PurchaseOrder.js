const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const PurchaseOrder = sequelize.define('PurchaseOrder', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    orderNumber: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
        field: 'order_number'
    },
    supplierId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'supplier_id',
        references: { model: 'suppliers', key: 'id' },
        onDelete: 'SET NULL'
    },
    warehouseId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'warehouse_id',
        references: { model: 'warehouses', key: 'id' },
        onDelete: 'RESTRICT'
    },
    status: {
        type: DataTypes.ENUM('Pending', 'Completed'),
        allowNull: false,
        defaultValue: 'Pending'
    },
    isGrnCreated: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: 'is_grn_created'
    },
    orderDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: 'order_date'
    },
    distributorName: {
        type: DataTypes.STRING(200),
        allowNull: true,
        field: 'distributor_name'
    },
    distributorCode: {
        type: DataTypes.STRING(50),
        allowNull: true,
        field: 'distributor_code'
    },
    shipToCode: {
        type: DataTypes.STRING(50),
        allowNull: true,
        field: 'ship_to_code'
    },
    salesOrderRef: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'sales_order_ref'
    },
    paymentMode: {
        type: DataTypes.STRING(30),
        allowNull: true,
        field: 'payment_mode'
    },
    paymentChequeNo: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'payment_cheque_no'
    },
    paymentBank: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'payment_bank'
    },
    paymentBranch: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'payment_branch'
    },
    supplyMode: {
        type: DataTypes.STRING(20),
        allowNull: true,
        field: 'supply_mode'
    },
    supplyWarehouse: {
        type: DataTypes.STRING(200),
        allowNull: true,
        field: 'supply_warehouse'
    },
    qtyOpc: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0,
        field: 'qty_opc'
    },
    qtyPcc: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0,
        field: 'qty_pcc'
    },
    qtyPsc: {
        type: DataTypes.DECIMAL(15, 4),
        allowNull: false,
        defaultValue: 0,
        field: 'qty_psc'
    },
    driverName: {
        type: DataTypes.STRING(150),
        allowNull: true,
        field: 'driver_name'
    },
    driverLicenceNo: {
        type: DataTypes.STRING(80),
        allowNull: true,
        field: 'driver_licence_no'
    },
    vehiclePlateNumber: {
        type: DataTypes.STRING(80),
        allowNull: true,
        field: 'vehicle_plate_number'
    },
    truckNo: {
        type: DataTypes.STRING(80),
        allowNull: true,
        field: 'truck_no'
    },
    gateTokenNo: {
        type: DataTypes.STRING(80),
        allowNull: true,
        field: 'gate_token_no'
    },
    gateDateTime: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'gate_date_time'
    },
}, {
    tableName: 'purchase_orders',
    timestamps: true,
    paranoid: true
});

module.exports = PurchaseOrder;
