const salesOrderService = require('./services/salesOrderService');
console.log('--- SalesOrderService Exports ---');
console.log(Object.keys(salesOrderService));
console.log('submitOrder type:', typeof salesOrderService.submitOrder);
process.exit(0);
