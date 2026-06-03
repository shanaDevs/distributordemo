/**
 * Backfill stock_ledger with IN entries for GRNs that were completed before
 * the app wrote to stock_ledger on GRN complete. Run once so "available"
 * stock (e.g. on sales order product cards) reflects those receipts.
 *
 * Run from server dir: node scripts/backfill-stock-ledger-from-grn.js
 */
require('dotenv').config();
const { sequelize } = require('../config/database');
const { GRN, GRNLineItem, StockLedger } = require('../models');

async function main() {
    try {
        await sequelize.authenticate();
        console.log('Database connected.\n');

        const completed = await GRN.findAll({
            where: { status: 'Completed' },
            include: [{ model: GRNLineItem, as: 'lineItems' }],
        });

        let added = 0;
        let skipped = 0;

        for (const grn of completed) {
            const lineItems = grn.lineItems || [];
            for (const line of lineItems) {
                const qty = parseFloat(line.receivedQuantity) || 0;
                if (qty <= 0) continue;

                const existing = await StockLedger.findOne({
                    where: {
                        warehouseId: grn.warehouseId,
                        productId: line.productId,
                        referenceType: 'GRN',
                        referenceId: grn.id,
                    },
                });
                if (existing) {
                    skipped += 1;
                    continue;
                }

                await StockLedger.create({
                    warehouseId: grn.warehouseId,
                    productId: line.productId,
                    type: 'IN',
                    quantity: qty,
                    referenceType: 'GRN',
                    referenceId: grn.id,
                });
                added += 1;
                console.log(`  GRN #${grn.id} (${grn.grnNumber}): product ${line.productId} +${qty}`);
            }
        }

        console.log(`\nDone. Added ${added} stock_ledger IN entries, skipped ${skipped} (already present).`);
    } catch (e) {
        console.error(e);
        process.exit(1);
    } finally {
        await sequelize.close();
    }
}

main();
