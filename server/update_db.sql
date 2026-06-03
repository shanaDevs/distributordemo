-- =============================================================================
-- update_db.sql
-- Safe incremental DB update — compatible with MySQL 5.7 and 8.0+
-- =============================================================================

DELIMITER $$

-- Helper procedure to add a column safely
DROP PROCEDURE IF EXISTS _add_col$$
CREATE PROCEDURE _add_col(
    IN tableName VARCHAR(64),
    IN colName VARCHAR(64),
    IN colDef TEXT
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = tableName
          AND COLUMN_NAME = colName
    ) THEN
        SET @sql = CONCAT('ALTER TABLE `', tableName, '` ADD COLUMN `', colName, '` ', colDef);
        PREPARE stmt FROM @sql;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END$$

-- Helper procedure to add an index safely
DROP PROCEDURE IF EXISTS _add_idx$$
CREATE PROCEDURE _add_idx(
    IN tableName VARCHAR(64),
    IN idxName VARCHAR(64),
    IN idxCols VARCHAR(255)
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = tableName
          AND INDEX_NAME = idxName
    ) THEN
        SET @sql = CONCAT('CREATE INDEX `', idxName, '` ON `', tableName, '` (', idxCols, ')');
        PREPARE stmt FROM @sql;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END$$

-- Helper procedure to add a foreign key safely
DROP PROCEDURE IF EXISTS _add_fk$$
CREATE PROCEDURE _add_fk(
    IN tableName VARCHAR(64),
    IN fkName VARCHAR(64),
    IN colName VARCHAR(64),
    IN refTable VARCHAR(64),
    IN refCol VARCHAR(64)
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = tableName
          AND CONSTRAINT_NAME = fkName
    ) THEN
        SET @sql = CONCAT('ALTER TABLE `', tableName, '` ADD CONSTRAINT `', fkName, '` FOREIGN KEY (`', colName, '`) REFERENCES `', refTable, '`(`', refCol, '`) ON UPDATE CASCADE ON DELETE SET NULL');
        PREPARE stmt FROM @sql;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END$$

DELIMITER ;

-- ─── 1. Suppliers ────────────────────────────────────────────────────────────
CALL _add_col('suppliers', 'category', 'VARCHAR(100) NULL AFTER address');
CALL _add_col('suppliers', 'default_tax_info', 'VARCHAR(500) NULL AFTER category');
CALL _add_col('suppliers', 'terms', 'TEXT NULL AFTER default_tax_info');

-- ─── 2. Purchase Orders ──────────────────────────────────────────────────────
CALL _add_col('purchase_orders', 'is_grn_created', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER status');

-- ─── 3. Users ────────────────────────────────────────────────────────────────
CALL _add_col('users', 'designation', 'VARCHAR(100) NULL AFTER address');

-- ─── 4. Sales Orders ─────────────────────────────────────────────────────────
CALL _add_col('sales_orders', 'payment_type', 'VARCHAR(20) NULL DEFAULT NULL');
CALL _add_col('sales_orders', 'cheque_number', 'VARCHAR(100) NULL DEFAULT NULL');
CALL _add_col('sales_orders', 'cheque_date', 'DATE NULL DEFAULT NULL');
CALL _add_col('sales_orders', 'loading_code', 'VARCHAR(50) NULL DEFAULT NULL COMMENT "Auto-generated loading batch code"');
CALL _add_idx('sales_orders', 'idx_sales_orders_loading_code', 'loading_code');

-- ─── 5. Create refs table ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `refs` (
    `id`         INT          NOT NULL AUTO_INCREMENT,
    `name`       VARCHAR(200) NOT NULL,
    `mobile`     VARCHAR(20)  NULL,
    `email`      VARCHAR(100) NULL,
    `address`    VARCHAR(500) NULL,
    `notes`      TEXT         NULL,
    `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── 6. Customers: ref_id FK ─────────────────────────────────────────────────
CALL _add_col('customers', 'ref_id', 'INT NULL');
CALL _add_fk('customers', 'fk_customers_ref', 'ref_id', 'refs', 'id');

-- ─── 7. Users: ref_id FK ─────────────────────────────────────────────────────
CALL _add_col('users', 'ref_id', 'INT NULL');
CALL _add_fk('users', 'fk_users_ref', 'ref_id', 'refs', 'id');

-- ─── 8. Sales Orders: ref_id FK ────────────────────────────────────────────────
CALL _add_col('sales_orders', 'ref_id', 'INT NULL');
CALL _add_fk('sales_orders', 'fk_sales_orders_ref', 'ref_id', 'refs', 'id');

-- ─── 9. Sequences ────────────────────────────────────────────────────────────
INSERT IGNORE INTO `sequences` (`name`, `current_value`) VALUES ('loading_batch', 0);
-- ─── 10. Sales Orders: Make warehouse_id nullable ──────────────────────────
-- Modify warehouse_id column to allow NULL
ALTER TABLE `sales_orders` 
MODIFY COLUMN `warehouse_id` INT NULL;

-- Drop old foreign key constraint if exists
ALTER TABLE `sales_orders` 
DROP FOREIGN KEY IF EXISTS `sales_orders_ibfk_1`;

-- Add new foreign key with SET NULL on delete
ALTER TABLE `sales_orders` 
ADD CONSTRAINT `fk_sales_orders_warehouse` 
FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) 
ON UPDATE CASCADE ON DELETE SET NULL;
-- ─── 11. Financial Ledger ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `financial_ledger` (
    `id`           INT            NOT NULL AUTO_INCREMENT,
    `date`         DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `type`         VARCHAR(20)    NOT NULL,
    `reference_id` INT            NULL,
    `reference_no` VARCHAR(100)   NULL,
    `customer_id`  INT            NOT NULL,
    `ref_id`       INT            NULL,
    `route_id`     INT            NULL,
    `debit`        DECIMAL(15, 4) NOT NULL DEFAULT 0.0000,
    `credit`       DECIMAL(15, 4) NOT NULL DEFAULT 0.0000,
    `balance`      DECIMAL(15, 4) NOT NULL DEFAULT 0.0000,
    `description`  VARCHAR(255)   NULL,
    `created_at`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_ledger_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_ledger_ref` FOREIGN KEY (`ref_id`) REFERENCES `refs` (`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_ledger_route` FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cleanup
DROP PROCEDURE IF EXISTS _add_col;
DROP PROCEDURE IF EXISTS _add_idx;
DROP PROCEDURE IF EXISTS _add_fk;


-- =============================================================================
-- Done. All changes applied safely.
-- =============================================================================
