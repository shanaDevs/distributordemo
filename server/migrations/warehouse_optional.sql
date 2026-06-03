-- =============================================================================
-- warehouse_optional.sql
-- Makes warehouse_id optional in sales_orders table
-- This allows orders to be created without warehouse assignment
-- Admin can assign warehouse to refs later, and future orders will track stock
-- =============================================================================

-- Step 1: Modify warehouse_id column to allow NULL
ALTER TABLE `sales_orders` 
MODIFY COLUMN `warehouse_id` INT NULL;

-- Step 2: Drop old foreign key constraint (if it exists)
-- Note: If the constraint name is different, modify accordingly
ALTER TABLE `sales_orders` 
DROP FOREIGN KEY IF EXISTS `sales_orders_ibfk_1`;

-- Step 3: Add new foreign key constraint with SET NULL on delete
-- This ensures if a warehouse is deleted, orders are set to warehouse_id = NULL
ALTER TABLE `sales_orders` 
ADD CONSTRAINT `fk_sales_orders_warehouse` 
FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) 
ON UPDATE CASCADE ON DELETE SET NULL;

-- Verify the change
DESCRIBE `sales_orders` `warehouse_id`;

-- =============================================================================
-- Done. warehouse_id in sales_orders is now nullable.
-- =============================================================================
