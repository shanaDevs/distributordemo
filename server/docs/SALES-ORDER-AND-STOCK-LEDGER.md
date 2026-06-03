# Sales Order & Stock Ledger – Backend Logic

## Transaction-based stock ledger

Stock is managed as a **ledger** (double-entry style). Do not update a single `total_stock` column.

- **`stock_ledger`** table: each row is one movement with `type` and signed `quantity`.
- **Available qty** for a product in a warehouse = `SUM(quantity)` over all ledger rows for that `(warehouse_id, product_id)`.
- **Types and signs:**
  - **IN**: positive quantity (e.g. +50) – stock received (e.g. from GRN).
  - **ALLOCATED**: negative quantity (e.g. -10) – reserved for a pending sales order.
  - **SOLD**: negative quantity – same as ALLOCATED but after order is confirmed (we **update** the same row from ALLOCATED to SOLD on confirm).
  - **Release (revoke)**: positive ALLOCATED entry (e.g. +10) – cancels a previous allocation.

## Using MySQL transactions to avoid race conditions

All operations that **read then write** stock (e.g. “check available, then allocate”) must run inside a **single database transaction** so that two concurrent requests cannot both see the same “available” and over-allocate.

### 1. Start a transaction

Use Sequelize’s transaction so that MySQL runs with `START TRANSACTION` and later `COMMIT` or `ROLLBACK`:

```javascript
const { sequelize } = require('../config/database');

const t = await sequelize.transaction();
try {
  // 2. Read (e.g. get available qty)
  // 3. Validate (e.g. available >= requested qty)
  // 4. Write (e.g. insert ALLOCATED row, create order line)
  await t.commit();
} catch (e) {
  await t.rollback();
  throw e;
}
```

### 2. Pass the transaction to every DB call in the same flow

- **Reads**: e.g. `getAvailable(warehouseId, productId, t)` so the sum is computed in the same transaction (consistent snapshot in MySQL with default isolation).
- **Writes**: e.g. `StockLedger.create({ ... }, { transaction: t })`, `SalesOrderLine.create({ ... }, { transaction: t })`.

This keeps **check** and **allocate** atomic: no other request can commit a change between your read and your write.

### 3. Where we use transactions in this app

- **Initiate sales order**: transaction used only for generating the next invoice number (sequence increment + read).
- **Add line (allocate)**:
  - Start transaction.
  - Get available qty for `(order.warehouseId, productId)`.
  - If available < requested qty → throw, rollback.
  - Insert one `stock_ledger` row: type `ALLOCATED`, quantity `-requestedQty`, `reference_type = 'SALES_ORDER'`, `reference_id = orderId`.
  - Insert `sales_order_lines` row with `stock_ledger_id` pointing to that ledger row.
  - Commit.
- **Remove line (revoke allocation)**:
  - Start transaction.
  - Insert one `stock_ledger` row: type `ALLOCATED`, quantity `+line.quantity` (compensating entry), `reference_type = 'SALES_ORDER_RELEASE'`.
  - Delete the `sales_order_lines` row.
  - Commit.
- **Confirm order**:
  - Start transaction.
  - For each order line that has `stock_ledger_id`, update that ledger row: set `type = 'SOLD'` (quantity stays negative).
  - Update sales order `status = 'CONFIRMED'`.
  - Commit.
- **Revoke order**:
  - Start transaction.
  - For each line, insert compensating `stock_ledger` row: type `ALLOCATED`, quantity `+line.quantity`.
  - Update sales order `status = 'REVOKED'`.
  - Commit.

### 4. GRN and ledger (IN entries)

When a GRN is **completed**, you should record stock receipt in the ledger so that “available” includes that stock:

- For each GRN line: insert one `stock_ledger` row with:
  - `warehouse_id` = GRN’s warehouse
  - `product_id` = line’s product
  - `type = 'IN'`
  - `quantity = +received_quantity`
  - `reference_type = 'GRN'`, `reference_id = grnId`

Do this inside a **transaction** after the GRN is marked completed, so that either all IN entries are written or none.

## Summary

- **Ledger**: only `stock_ledger` rows; available = `SUM(quantity)` per warehouse + product.
- **Race safety**: use `sequelize.transaction()` for any flow that “read available → validate → write ledger (and/or order lines)”.
- **Pass `transaction`** into every query in that flow so everything commits or rolls back together.
