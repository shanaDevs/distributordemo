const { Warehouse } = require('../models');

async function checkWarehouses() {
    try {
        const hubs = await Warehouse.findAll();
        console.log(`Total Warehouses: ${hubs.length}`);
        hubs.forEach(h => console.log(`- ${h.name} (ID: ${h.id})`));
    } catch (error) {
        console.error('Error:', error.message);
    }
}

if (require.main === module) {
    checkWarehouses().then(() => process.exit(0));
}
