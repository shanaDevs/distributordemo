'use strict';

/** @param {import('sequelize').QueryInterface} queryInterface */
async function up(queryInterface) {
    await queryInterface.sequelize.query(`
        ALTER TABLE purchase_orders
            ADD COLUMN distributor_name VARCHAR(200) NULL AFTER order_date,
            ADD COLUMN distributor_code VARCHAR(50) NULL AFTER distributor_name,
            ADD COLUMN ship_to_code VARCHAR(50) NULL AFTER distributor_code,
            ADD COLUMN sales_order_ref VARCHAR(100) NULL AFTER ship_to_code,
            ADD COLUMN payment_mode VARCHAR(30) NULL AFTER sales_order_ref,
            ADD COLUMN payment_cheque_no VARCHAR(100) NULL AFTER payment_mode,
            ADD COLUMN payment_bank VARCHAR(100) NULL AFTER payment_cheque_no,
            ADD COLUMN payment_branch VARCHAR(100) NULL AFTER payment_bank,
            ADD COLUMN supply_mode VARCHAR(20) NULL AFTER payment_branch,
            ADD COLUMN supply_warehouse VARCHAR(200) NULL AFTER supply_mode,
            ADD COLUMN qty_opc DECIMAL(15,4) NOT NULL DEFAULT 0 AFTER supply_warehouse,
            ADD COLUMN qty_pcc DECIMAL(15,4) NOT NULL DEFAULT 0 AFTER qty_opc,
            ADD COLUMN qty_psc DECIMAL(15,4) NOT NULL DEFAULT 0 AFTER qty_pcc,
            ADD COLUMN driver_name VARCHAR(150) NULL AFTER qty_psc,
            ADD COLUMN driver_licence_no VARCHAR(80) NULL AFTER driver_name,
            ADD COLUMN truck_no VARCHAR(80) NULL AFTER driver_licence_no,
            ADD COLUMN gate_token_no VARCHAR(80) NULL AFTER truck_no,
            ADD COLUMN gate_date_time DATETIME NULL AFTER gate_token_no
    `);
}

/** @param {import('sequelize').QueryInterface} queryInterface */
async function down(queryInterface) {
    const cols = [
        'distributor_name', 'distributor_code', 'ship_to_code', 'sales_order_ref',
        'payment_mode', 'payment_cheque_no', 'payment_bank', 'payment_branch',
        'supply_mode', 'supply_warehouse', 'qty_opc', 'qty_pcc', 'qty_psc',
        'driver_name', 'driver_licence_no', 'truck_no', 'gate_token_no', 'gate_date_time',
    ];
    for (const col of cols) {
        await queryInterface.sequelize.query(`ALTER TABLE purchase_orders DROP COLUMN ${col}`);
    }
}

module.exports = { up, down };
