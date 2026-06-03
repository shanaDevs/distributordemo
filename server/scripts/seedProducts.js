const { Product, Category, Warehouse, WarehouseStock } = require('../models');

async function seedSampleProducts() {
    try {
        console.log('🚀 Seeding sample products...');

        // 1. Get or Create a Category
        const [category] = await Category.findOrCreate({
            where: { name: 'General' },
            defaults: { code: 'CAT-GEN', name: 'General' }
        });

        // 2. Get the first Warehouse
        const warehouse = await Warehouse.findOne();
        if (!warehouse) {
            console.error('❌ No warehouse found. Please create one first.');
            return;
        }

        // 3. Create Sample Products
        const sampleProducts = [
            { code: 'P001', name: 'Premium Coffee 250g', mrp: 1200, costing: 800, selling: 1000, categoryId: category.id },
            { code: 'P002', name: 'Organic Tea 100g', mrp: 600, costing: 350, selling: 500, categoryId: category.id },
            { code: 'P003', name: 'Dark Chocolate 80g', mrp: 450, costing: 280, selling: 400, categoryId: category.id },
            { code: 'P004', name: 'Whole Wheat Biscuits', mrp: 300, costing: 180, selling: 250, categoryId: category.id },
            { code: 'P005', name: 'Mineral Water 1L', mrp: 100, costing: 40, selling: 80, categoryId: category.id }
        ];

        for (const pData of sampleProducts) {
            const [product] = await Product.findOrCreate({
                where: { code: pData.code },
                defaults: pData
            });

            // 4. Add Stock to the Warehouse
            await WarehouseStock.findOrCreate({
                where: { warehouseId: warehouse.id, productId: product.id },
                defaults: { quantity: 100 }
            });
            
            console.log(`✅ Product seeded: ${product.name} (Stock: 100 in ${warehouse.name})`);
        }

        console.log('✨ Seeding completed successfully!');
    } catch (error) {
        console.error('❌ Error seeding products:', error.message);
    }
}

if (require.main === module) {
    seedSampleProducts().then(() => process.exit(0));
}

module.exports = seedSampleProducts;
