const { sequelize } = require('../config/database');

async function up() {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS cement_daily_summary (
            id            INT AUTO_INCREMENT PRIMARY KEY,
            report_date   VARCHAR(50)     NULL,
            customer_name VARCHAR(200)    NOT NULL,
            bill_no       VARCHAR(50)     NULL,
            total_qty     DECIMAL(12,2)   DEFAULT 0,
            bag_price     DECIMAL(12,2)   DEFAULT 0,
            total_amount  DECIMAL(15,2)   DEFAULT 0,
            received_amount DECIMAL(15,2) DEFAULT 0,
            balance       DECIMAL(15,2)   DEFAULT 0,
            sales_rep     VARCHAR(100)    NULL,
            import_batch  VARCHAR(200)    NULL,
            due_days_label VARCHAR(50)    NULL,
            created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_customer_name (customer_name(50)),
            INDEX idx_sales_rep     (sales_rep),
            INDEX idx_balance       (balance),
            INDEX idx_import_batch  (import_batch(50))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
}

async function down() {
    await sequelize.query(`DROP TABLE IF EXISTS cement_daily_summary;`);
}

module.exports = { up, down };
