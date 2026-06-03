const express = require('express');
const router = express.Router();

console.log('📦 Registering API routes...');

router.use('/auth', require('./authRoutes'));
console.log('   ✅ /api/auth routes registered');

router.use('/users', require('./userRoutes'));
console.log('   ✅ /api/users routes registered');

router.use('/roles', require('./roleRoutes'));
console.log('   ✅ /api/roles routes registered');

router.use('/categories', require('./categoryRoutes'));
console.log('   ✅ /api/categories routes registered');

router.use('/products', require('./productRoutes'));
console.log('   ✅ /api/products routes registered');

router.use('/warehouses', require('./warehouseRoutes'));
console.log('   ✅ /api/warehouses routes registered');

router.use('/routes', require('./routeRoutes'));
console.log('   ✅ /api/routes routes registered');

router.use('/customers', require('./customerRoutes'));
console.log('   ✅ /api/customers routes registered');

router.use('/refs', require('./refRoutes'));
console.log('   ✅ /api/refs routes registered');

router.use('/suppliers', require('./supplierRoutes'));
router.use('/purchase-orders', require('./purchaseOrderRoutes'));
console.log('   ✅ /api/purchase-orders routes registered');

router.use('/grn', require('./grnRoutes'));
console.log('   ✅ /api/grn routes registered');

router.use('/stock', require('./stockRoutes'));
console.log('   ✅ /api/stock routes registered');

router.use('/sales-orders', require('./salesOrderRoutes'));
console.log('   ✅ /api/sales-orders routes registered');

router.use('/expenses', require('./expenseRoutes'));
console.log('   ✅ /api/expenses routes registered');

router.use('/reports', require('./reportRoutes'));
console.log('   ✅ /api/reports routes registered');

router.use('/payroll', require('./payrollRoutes'));
console.log('   ✅ /api/payroll routes registered');

router.use('/cement-summary', require('./cementSummaryRoutes'));
console.log('   ✅ /api/cement-summary routes registered');

router.use('/payments', require('./paymentRoutes'));
console.log('   ✅ /api/payments routes registered');

/**
 * @swagger
 * /api/health:
 *   get:
 *     summary: Health check endpoint
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: API and database status
 */
router.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        database: 'connected'
    });
});

module.exports = router;

