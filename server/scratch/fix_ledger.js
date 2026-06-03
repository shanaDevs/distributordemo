const { FinancialLedger, Customer } = require('../models');

async function fixLedger() {
    try {
        console.log('Starting ledger data fix...');
        const entries = await FinancialLedger.findAll();
        console.log(`Found ${entries.length} entries to check.`);
        
        let fixedCount = 0;
        for (const entry of entries) {
            if (!entry.routeId || !entry.refId) {
                const customer = await Customer.findByPk(entry.customerId);
                if (customer) {
                    await entry.update({
                        routeId: customer.routeId,
                        refId: customer.refId
                    });
                    fixedCount++;
                }
            }
        }
        console.log(`Successfully updated ${fixedCount} entries with Route/Ref info.`);
        process.exit(0);
    } catch (error) {
        console.error('Error fixing ledger:', error);
        process.exit(1);
    }
}

fixLedger();
