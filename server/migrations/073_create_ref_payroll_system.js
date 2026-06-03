'use strict';

const { sequelize } = require('../config/database');
const { DataTypes } = require('sequelize');

module.exports = {
    async up() {
        // 1. RefPayroll Table
        await sequelize.query(`
            CREATE TABLE IF NOT EXISTS ref_payroll (
                id INT AUTO_INCREMENT PRIMARY KEY,
                ref_id INT NULL,
                user_id INT NULL,
                type ENUM('ORDER_COMMISSION', 'COLLECTION_COMMISSION', 'BASE_SALARY', 'ALLOWANCE', 'DEDUCTION', 'ADVANCE') NOT NULL,
                amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
                status ENUM('PENDING', 'GRANTED', 'PAID') NOT NULL DEFAULT 'PENDING',
                related_id INT NULL,
                related_type VARCHAR(50) NULL,
                month VARCHAR(10) NULL, -- Format: YYYY-MM
                json_details JSON NULL,
                notes TEXT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (ref_id) REFERENCES refs(id) ON DELETE SET NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB;
        `);

        // 2. RefPayrollSettings Table
        await sequelize.query(`
            CREATE TABLE IF NOT EXISTS ref_payroll_settings (
                id INT AUTO_INCREMENT PRIMARY KEY,
                ref_id INT NULL,
                user_id INT NULL,
                designation VARCHAR(100) NULL,
                base_salary DECIMAL(15, 2) DEFAULT 0,
                order_commission_rate DECIMAL(15, 2) DEFAULT 2.0,
                collection_commission_rate DECIMAL(15, 2) DEFAULT 100.0,
                collection_threshold DECIMAL(15, 2) DEFAULT 100000.0,
                allowances JSON NULL, -- Array of {label, amount}
                deductions JSON NULL, -- Array of {label, amount}
                dependent_commissions JSON NULL, -- Array of {productId/categoryId, rate}
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (ref_id) REFERENCES refs(id) ON DELETE SET NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB;
        `);

        // 3. RefAdvance Table
        await sequelize.query(`
            CREATE TABLE IF NOT EXISTS ref_advances (
                id INT AUTO_INCREMENT PRIMARY KEY,
                ref_id INT NULL,
                user_id INT NULL,
                amount DECIMAL(15, 2) NOT NULL,
                status ENUM('PENDING', 'APPROVED', 'REJECTED', 'DEDUCTED') NOT NULL DEFAULT 'PENDING',
                reason TEXT NULL,
                date DATE NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (ref_id) REFERENCES refs(id) ON DELETE SET NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB;
        `);
    },

    async down() {
        await sequelize.query('DROP TABLE IF EXISTS ref_advances');
        await sequelize.query('DROP TABLE IF EXISTS ref_payroll_settings');
        await sequelize.query('DROP TABLE IF EXISTS ref_payroll');
    }
};
