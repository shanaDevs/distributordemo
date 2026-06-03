const User = require('./User');
const { UserRole, ROLES, ROLE_LEVELS } = require('./UserRole');
const Role = require('./Role');
const Permission = require('./Permission');
const RolePermission = require('./RolePermission');
const Category = require('./Category');
const Product = require('./Product');
const Warehouse = require('./Warehouse');
const Supplier = require('./Supplier');
const PurchaseOrder = require('./PurchaseOrder');
const PurchaseOrderLineItem = require('./PurchaseOrderLineItem');
const GRN = require('./GRN');
const GRNLineItem = require('./GRNLineItem');
const StockTransaction = require('./StockTransaction');
const StockTransactionDetail = require('./StockTransactionDetail');
const WarehouseStock = require('./WarehouseStock');
const Route = require('./Route');
const Customer = require('./Customer');
const Ref = require('./Ref');
const StockLedger = require('./StockLedger');
const SalesOrder = require('./SalesOrder');
const SalesOrderLine = require('./SalesOrderLine');
const ExpenseCategory = require('./ExpenseCategory');
const Expense = require('./Expense');
const RefPayment = require('./RefPayment');
const FinancialLedger = require('./FinancialLedger');
const PayrollEntry = require('./PayrollEntry');
const PayrollSettings = require('./PayrollSettings');
const PayrollAdvance = require('./PayrollAdvance');
const PayrollTemplate = require('./PayrollTemplate');


// Route <-> Customer
Route.hasMany(Customer, { foreignKey: 'routeId', as: 'customers' });
Customer.belongsTo(Route, { foreignKey: 'routeId', as: 'route' });

// Ref <-> Customer
Ref.hasMany(Customer, { foreignKey: 'refId', as: 'customers' });
Customer.belongsTo(Ref, { foreignKey: 'refId', as: 'ref' });

// Ref <-> User
Ref.hasMany(User, { foreignKey: 'refId', as: 'users' });
User.belongsTo(Ref, { foreignKey: 'refId', as: 'ref' });

// Ref <-> Warehouse
Ref.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' });
Warehouse.hasMany(Ref, { foreignKey: 'warehouseId', as: 'refs' });

// User <-> UserRole <-> Role
User.hasOne(UserRole, { foreignKey: 'userId', as: 'userRole' });
UserRole.belongsTo(User, { foreignKey: 'userId', as: 'user' });
UserRole.belongsTo(Role, { foreignKey: 'roleId', as: 'roleRef' });
Role.hasMany(UserRole, { foreignKey: 'roleId', as: 'userRoles' });

// Role <-> Permission (via RolePermission)
Role.belongsToMany(Permission, { through: RolePermission, foreignKey: 'roleId', otherKey: 'permissionId', as: 'permissions' });
Permission.belongsToMany(Role, { through: RolePermission, foreignKey: 'permissionId', otherKey: 'roleId', as: 'roles' });
RolePermission.belongsTo(Role, { foreignKey: 'roleId' });
RolePermission.belongsTo(Permission, { foreignKey: 'permissionId' });
Role.hasMany(RolePermission, { foreignKey: 'roleId' });
Permission.hasMany(RolePermission, { foreignKey: 'permissionId' });

// Category self-reference
Category.belongsTo(Category, { as: 'parent', foreignKey: 'parentId' });
Category.hasMany(Category, { as: 'children', foreignKey: 'parentId' });

// ExpenseCategory self-reference
ExpenseCategory.belongsTo(ExpenseCategory, { as: 'parent', foreignKey: 'parentId' });
ExpenseCategory.hasMany(ExpenseCategory, { as: 'children', foreignKey: 'parentId' });

// Expense -> ExpenseCategory
Expense.belongsTo(ExpenseCategory, { foreignKey: 'expenseCategoryId', as: 'category' });
ExpenseCategory.hasMany(Expense, { foreignKey: 'expenseCategoryId', as: 'expenses' });

// Expense -> User (CreatedBy)
Expense.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
User.hasMany(Expense, { foreignKey: 'createdBy', as: 'expenses' });

// Expense -> Supplier (LANWA payable)
Expense.belongsTo(Supplier, { foreignKey: 'supplierId', as: 'supplier' });
Supplier.hasMany(Expense, { foreignKey: 'supplierId', as: 'expenses' });

// Product -> Category
Product.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });
Category.hasMany(Product, { foreignKey: 'categoryId', as: 'products' });

// PurchaseOrder
PurchaseOrder.belongsTo(Supplier, { foreignKey: 'supplierId', as: 'supplier' });
PurchaseOrder.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' });
PurchaseOrder.hasMany(PurchaseOrderLineItem, { foreignKey: 'purchaseOrderId', as: 'lineItems' });
PurchaseOrderLineItem.belongsTo(PurchaseOrder, { foreignKey: 'purchaseOrderId' });
PurchaseOrderLineItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
Supplier.hasMany(PurchaseOrder, { foreignKey: 'supplierId' });

// GRN
GRN.belongsTo(PurchaseOrder, { foreignKey: 'purchaseOrderId', as: 'purchaseOrder' });
GRN.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' });
GRN.hasMany(GRNLineItem, { foreignKey: 'grnId', as: 'lineItems' });
GRNLineItem.belongsTo(GRN, { foreignKey: 'grnId' });
GRNLineItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
PurchaseOrder.hasMany(GRN, { foreignKey: 'purchaseOrderId', as: 'grns' });

// StockTransaction
StockTransaction.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' });
StockTransaction.hasMany(StockTransactionDetail, { foreignKey: 'stockTransactionId', as: 'details' });
StockTransactionDetail.belongsTo(StockTransaction, { foreignKey: 'stockTransactionId' });
StockTransactionDetail.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

// WarehouseStock
WarehouseStock.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' });
WarehouseStock.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
Warehouse.hasMany(WarehouseStock, { foreignKey: 'warehouseId', as: 'warehouseStocks' });
Product.hasMany(WarehouseStock, { foreignKey: 'productId', as: 'warehouseStocks' });

// StockLedger
StockLedger.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' });
StockLedger.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

// SalesOrder
SalesOrder.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' });
SalesOrder.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer' });
SalesOrder.belongsTo(Route, { foreignKey: 'routeId', as: 'route' });
SalesOrder.hasMany(SalesOrderLine, { foreignKey: 'salesOrderId', as: 'lines' });
SalesOrderLine.belongsTo(SalesOrder, { foreignKey: 'salesOrderId' });
SalesOrderLine.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
SalesOrderLine.belongsTo(StockLedger, { foreignKey: 'stockLedgerId', as: 'stockLedger' });
Customer.hasMany(SalesOrder, { foreignKey: 'customerId' });
Route.hasMany(SalesOrder, { foreignKey: 'routeId' });
Ref.hasMany(SalesOrder, { foreignKey: 'refId', as: 'salesOrders' });
SalesOrder.belongsTo(Ref, { foreignKey: 'refId', as: 'ref' });
SalesOrder.hasMany(RefPayment, { foreignKey: 'salesOrderId', as: 'payments' });
RefPayment.belongsTo(SalesOrder, { foreignKey: 'salesOrderId', as: 'salesOrder' });

// FinancialLedger
FinancialLedger.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer' });
Customer.hasMany(FinancialLedger, { foreignKey: 'customerId', as: 'ledgerEntries' });
FinancialLedger.belongsTo(Ref, { foreignKey: 'refId', as: 'ref' });
Ref.hasMany(FinancialLedger, { foreignKey: 'refId', as: 'ledgerEntries' });
FinancialLedger.belongsTo(Route, { foreignKey: 'routeId', as: 'route' });
Route.hasMany(FinancialLedger, { foreignKey: 'routeId', as: 'ledgerEntries' });

// PayrollEntry associations
PayrollEntry.belongsTo(Ref, { foreignKey: 'refId', as: 'ref' });
Ref.hasMany(PayrollEntry, { foreignKey: 'refId', as: 'payrollEntries' });
PayrollEntry.belongsTo(User, { foreignKey: 'userId', as: 'user' });
User.hasMany(PayrollEntry, { foreignKey: 'userId', as: 'payrollEntries' });

PayrollEntry.belongsTo(SalesOrder, { foreignKey: 'relatedId', constraints: false, as: 'salesOrder' });
PayrollEntry.belongsTo(RefPayment, { foreignKey: 'relatedId', constraints: false, as: 'payment' });

// PayrollSettings associations
Ref.hasOne(PayrollSettings, { foreignKey: 'refId', as: 'payrollSettings' });
PayrollSettings.belongsTo(Ref, { foreignKey: 'refId', as: 'ref' });
User.hasOne(PayrollSettings, { foreignKey: 'userId', as: 'payrollSettings' });
PayrollSettings.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// PayrollAdvance associations
Ref.hasMany(PayrollAdvance, { foreignKey: 'refId', as: 'advances' });
PayrollAdvance.belongsTo(Ref, { foreignKey: 'refId', as: 'ref' });
User.hasMany(PayrollAdvance, { foreignKey: 'userId', as: 'advances' });
PayrollAdvance.belongsTo(User, { foreignKey: 'userId', as: 'user' });


module.exports = {
    User,
    UserRole,
    ROLES,
    ROLE_LEVELS,
    Role,
    Permission,
    RolePermission,
    Category,
    Product,
    Warehouse,
    Supplier,
    PurchaseOrder,
    PurchaseOrderLineItem,
    GRN,
    GRNLineItem,
    StockTransaction,
    StockTransactionDetail,
    WarehouseStock,
    Route,
    Customer,
    Ref,
    StockLedger,
    SalesOrder,
    SalesOrderLine,
    ExpenseCategory,
    Expense,
    RefPayment,
    FinancialLedger,
    PayrollEntry,
    PayrollSettings,
    PayrollAdvance,
    PayrollTemplate
};
