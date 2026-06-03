// Server Entry Point - Updated: 2026-04-29
const app = require('./app');
const config = require('./config/config');
const { sequelize } = require('./config/database');
const models = require('./models'); // Load all models to ensure they are registered for sync
const initializeMCPInstance = require('./mcp');
const globalContext = require('./config/global-context');
const { initializeEmailService } = require('./utils/emailService');

let server;

async function seedRoles() {
    try {
        const { Role } = require('./models');
        const roles = [
            { name: 'super admin', description: 'Full system access' },
            { name: 'admin', description: 'Administrative access' },
            { name: 'ref', description: 'Referral Agent access' }
        ];

        for (const roleData of roles) {
            await Role.findOrCreate({
                where: { name: roleData.name },
                defaults: roleData
            });
        }
        
        // Grant permissions to 'ref' role
        const refRole = await Role.findOne({ where: { name: 'ref' } });
        if (refRole) {
            const { Permission, RolePermission } = require('./models');
            const refPermissions = [
                { resource: 'warehouses', action: 'read' },
                { resource: 'customers', action: 'read' },
                { resource: 'customers', action: 'create' },
                { resource: 'customers', action: 'update' },
                { resource: 'products', action: 'read' },
                { resource: 'categories', action: 'read' },
                { resource: 'sales_orders', action: 'read' },
                { resource: 'sales_orders', action: 'create' }
            ];

            for (const pData of refPermissions) {
                const [permission] = await Permission.findOrCreate({
                    where: { resource: pData.resource, action: pData.action }
                });
                await RolePermission.findOrCreate({
                    where: { roleId: refRole.id, permissionId: permission.id }
                });
            }
        }
        
        // Ensure database ENUM is updated to support 'ref'
        await sequelize.query("ALTER TABLE user_roles MODIFY COLUMN role ENUM('super_admin', 'admin', 'user', 'ref') DEFAULT 'user'");
        
        // Ensure at least one warehouse exists for testing
        const { Warehouse, Product } = require('./models');
        const whCount = await Warehouse.count();
        if (whCount === 0) {
            await Warehouse.create({
                code: 'WH-001',
                name: 'Main Provisioning Hub',
                type: 'Main'
            });
            console.log('✅ Default Warehouse created');
        }

        // Seed sample products if none exist
        const pCount = await Product.count();
        if (pCount === 0) {
            const seedSampleProducts = require('./scripts/seedProducts');
            await seedSampleProducts();
        }
        
        console.log('✅ Core roles and Ref permissions synchronized');
    } catch (error) {
        console.error('❌ Error seeding roles:', error.message);
    }
}

async function seedFirstUserAsSuperAdmin() {
    try {
        await seedRoles();
        const { User, UserRole } = require('./models');

        const superAdminCount = await UserRole.count({ where: { role: 'super_admin' } });
        if (superAdminCount > 0) {
            console.log('✅ super_admin role already assigned — skipping seed');
            return;
        }

        let firstUser = await User.findOne({ order: [['id', 'ASC']] });

        if (!firstUser) {
            const email = process.env.ADMIN_EMAIL || 'admin@example.com';
            const password = process.env.ADMIN_PASSWORD || 'admin123';
            const name = process.env.ADMIN_NAME || 'Admin';

            firstUser = await User.create({
                name,
                email,
                password,
                mobile: '0000000000',
                emailVerified: true,
            });
            console.log(`✅ Auto-created admin user: ${email}`);
        }

        await UserRole.upsert({ userId: firstUser.id, role: 'super_admin' });

        if (!firstUser.emailVerified) {
            await firstUser.update({ emailVerified: true });
        }

        console.log(`✅ Assigned super_admin role to user #${firstUser.id} (${firstUser.email})`);
    } catch (error) {
        console.error('❌ Error seeding super_admin:', error.message);
    }
}

async function startServer() {
    // Initialize Email Service
    initializeEmailService();

    server = app.listen(config.port, async () => {
        console.log(`🚀 Server running on port ${config.port} in ${config.nodeEnv} mode`);
        console.log(`📡 API available at http://localhost:${config.port}/api`);
        console.log(`📚 API docs: http://localhost:${config.port}/api-docs`);
        console.log(`❤️  Health check: http://localhost:${config.port}/api/health`);

        try {
            console.log('🔄 Initializing MCP...');
            const mcpInstance = await initializeMCPInstance(app, server);
            globalContext.mcp.server = mcpInstance.mcpServer;
            globalContext.mcp.client = mcpInstance.mcpClient;
            globalContext.mcp.transporter = mcpInstance.transporter;
            if (mcpInstance.mcpServer) {
                console.log('✅ MCP initialized');
            }
        } catch (error) {
            console.warn('⚠️  MCP not available:', error.message);
        }

        const { purgeExpiredPurchaseOrders } = require('./services/purchaseOrderService');
        purgeExpiredPurchaseOrders().catch((err) =>
            console.warn('PO purge on startup:', err.message)
        );
        setInterval(() => {
            purgeExpiredPurchaseOrders().catch((err) =>
                console.warn('PO purge scheduled:', err.message)
            );
        }, 24 * 60 * 60 * 1000);
    });
}

sequelize
    .authenticate()
    .then(() => {
        console.log('✅ Database connected successfully');
        return sequelize.sync({ force: false, alter: true });
    })
    .then(() => {
        console.log('✅ Database synchronized');
        return sequelize.getQueryInterface().describeTable('sales_orders');
    })
    .then(async (columns) => {
        const qi = sequelize.getQueryInterface();
        const { DataTypes } = require('sequelize');
        if (!columns.payment_type) {
            await qi.addColumn('sales_orders', 'payment_type', { type: DataTypes.STRING(20), allowNull: true, defaultValue: null });
            console.log('✅ Added payment_type to sales_orders');
        }
        if (!columns.cheque_number) {
            await qi.addColumn('sales_orders', 'cheque_number', { type: DataTypes.STRING(100), allowNull: true, defaultValue: null });
            console.log('✅ Added cheque_number to sales_orders');
        }
        if (!columns.cheque_date) {
            await qi.addColumn('sales_orders', 'cheque_date', { type: DataTypes.DATEONLY, allowNull: true, defaultValue: null });
            console.log('✅ Added cheque_date to sales_orders');
        }
        if (!columns.cheque_status) {
            await qi.addColumn('sales_orders', 'cheque_status', { type: DataTypes.STRING(20), allowNull: true, defaultValue: null, comment: 'PENDING, CASHED, RETURNED' });
            console.log('✅ Added cheque_status to sales_orders');
        }
        if (!columns.bank) {
            await qi.addColumn('sales_orders', 'bank', { type: DataTypes.STRING(100), allowNull: true, defaultValue: null });
            console.log('✅ Added bank to sales_orders');
        }

        // Sync ref_payments columns
        const paymentCols = await qi.describeTable('ref_payments');
        if (!paymentCols.bank) {
            await qi.addColumn('ref_payments', 'bank', { type: DataTypes.STRING(100), allowNull: true, defaultValue: null });
            console.log('✅ Added bank to ref_payments');
        }
        if (!paymentCols.status) {
            await qi.addColumn('ref_payments', 'status', { type: DataTypes.STRING(20), allowNull: true, defaultValue: null, comment: 'PENDING, CASHED, RETURNED' });
            console.log('✅ Added status to ref_payments');
        }

        // Data migration: Populate status for existing records
        const [updateResult] = await sequelize.query(`
            UPDATE ref_payments 
            SET status = CASE 
                WHEN payment_type IN ('CASH', 'BANK') THEN 'CASHED'
                WHEN payment_type = 'CHEQUE' THEN 'PENDING'
                WHEN payment_type = 'CHEQUE_RETURN' THEN 'RETURNED'
                ELSE status
            END
            WHERE status IS NULL;
        `);
        console.log(`✅ Populated status for existing ref_payments (${updateResult.affectedRows || 0} records updated)`);
        // Ensure financial_ledger table exists manually if sync missed it
        await sequelize.query(`
            CREATE TABLE IF NOT EXISTS \`financial_ledger\` (
                \`id\`           INT            NOT NULL AUTO_INCREMENT,
                \`date\`         DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
                \`type\`         VARCHAR(20)    NOT NULL,
                \`reference_id\` INT            NULL,
                \`reference_no\` VARCHAR(100)   NULL,
                \`customer_id\`  INT            NOT NULL,
                \`ref_id\`       INT            NULL,
                \`route_id\`     INT            NULL,
                \`debit\`        DECIMAL(15, 4) NOT NULL DEFAULT 0.0000,
                \`credit\`       DECIMAL(15, 4) NOT NULL DEFAULT 0.0000,
                \`balance\`      DECIMAL(15, 4) NOT NULL DEFAULT 0.0000,
                \`description\`  VARCHAR(255)   NULL,
                \`created_at\`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
                \`updated_at\`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (\`id\`),
                KEY \`fk_ledger_customer\` (\`customer_id\`),
                KEY \`fk_ledger_ref\` (\`ref_id\`),
                KEY \`fk_ledger_route\` (\`route_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        console.log('✅ Ensured financial_ledger table existence');
        
        // Data fix: Populate route_id and ref_id for existing ledger entries if missing
        await sequelize.query(`
            UPDATE financial_ledger fl
            JOIN customers c ON fl.customer_id = c.id
            SET fl.route_id = c.route_id, fl.ref_id = c.ref_id
            WHERE fl.route_id IS NULL OR fl.ref_id IS NULL;
        `);
        console.log('✅ Synchronized Route/Ref data in financial_ledger');

        // ── Ensure payroll tables exist (safe for re-runs) ──────────────────
        await sequelize.query(`
            CREATE TABLE IF NOT EXISTS \`payroll_advances\` (
                \`id\`         INT            NOT NULL AUTO_INCREMENT,
                \`ref_id\`     INT            NULL,
                \`user_id\`    INT            NULL,
                \`amount\`     DECIMAL(15,2)  NOT NULL,
                \`status\`     ENUM('PENDING','APPROVED','REJECTED','DEDUCTED') NOT NULL DEFAULT 'PENDING',
                \`reason\`     TEXT           NULL,
                \`date\`       DATE           NULL,
                \`created_at\` DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
                \`updated_at\` DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (\`id\`),
                KEY \`idx_pa_ref\` (\`ref_id\`),
                KEY \`idx_pa_user\` (\`user_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        await sequelize.query(`
            CREATE TABLE IF NOT EXISTS \`payroll_entries\` (
                \`id\`           INT            NOT NULL AUTO_INCREMENT,
                \`ref_id\`       INT            NULL,
                \`user_id\`      INT            NULL,
                \`type\`         ENUM('ORDER_COMMISSION','COLLECTION_COMMISSION','BASE_SALARY','ALLOWANCE','DEDUCTION','ADVANCE') NOT NULL,
                \`amount\`       DECIMAL(15,2)  NOT NULL DEFAULT 0,
                \`status\`       ENUM('PENDING','GRANTED','PAID')  NOT NULL DEFAULT 'PENDING',
                \`related_id\`   INT            NULL,
                \`related_type\` VARCHAR(50)    NULL,
                \`month\`        VARCHAR(10)    NULL,
                \`json_details\` JSON           NULL,
                \`notes\`        TEXT           NULL,
                \`created_at\`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
                \`updated_at\`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (\`id\`),
                KEY \`idx_pe_ref\` (\`ref_id\`),
                KEY \`idx_pe_user\` (\`user_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        await sequelize.query(`
            CREATE TABLE IF NOT EXISTS \`payroll_settings\` (
                \`id\`                         INT            NOT NULL AUTO_INCREMENT,
                \`ref_id\`                     INT            NULL,
                \`user_id\`                    INT            NULL,
                \`base_salary\`                DECIMAL(15,2)  NOT NULL DEFAULT 0,
                \`order_commission_rate\`       DECIMAL(10,4)  NOT NULL DEFAULT 0,
                \`collection_commission_rate\`  DECIMAL(10,4)  NOT NULL DEFAULT 0,
                \`collection_threshold\`        DECIMAL(15,2)  NOT NULL DEFAULT 0,
                \`designation\`                VARCHAR(100)   NULL,
                \`allowances\`                 JSON           NULL,
                \`deductions\`                 JSON           NULL,
                \`created_at\`                 DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
                \`updated_at\`                 DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (\`id\`),
                KEY \`idx_ps_ref\` (\`ref_id\`),
                KEY \`idx_ps_user\` (\`user_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        await sequelize.query(`
            CREATE TABLE IF NOT EXISTS \`payroll_templates\` (
                \`id\`                         INT            NOT NULL AUTO_INCREMENT,
                \`name\`                       VARCHAR(100)   NOT NULL,
                \`designation\`                VARCHAR(100)   NULL,
                \`base_salary\`                DECIMAL(15,2)  NOT NULL DEFAULT 0,
                \`order_commission_rate\`       DECIMAL(10,4)  NOT NULL DEFAULT 0,
                \`collection_commission_rate\`  DECIMAL(10,4)  NOT NULL DEFAULT 0,
                \`collection_threshold\`        DECIMAL(15,2)  NOT NULL DEFAULT 0,
                \`allowances\`                 JSON           NULL,
                \`deductions\`                 JSON           NULL,
                \`created_at\`                 DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
                \`updated_at\`                 DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        console.log('✅ Ensured all payroll_* tables exist');
        // ────────────────────────────────────────────────────────────────────

        return seedFirstUserAsSuperAdmin();
    })
    .then(() => startServer())
    .catch(async (error) => {
        const isIndexError = error.name === 'SequelizeDatabaseError' &&
            (error.original?.code === 'ER_KEY_COLUMN_DOES_NOT_EXITS' ||
                error.original?.code === 'ER_DUP_KEYNAME' ||
                error.original?.code === 'ER_TOO_MANY_KEYS' ||
                error.message?.includes('Key column') ||
                error.message?.includes('Duplicate key name') ||
                error.message?.includes('Too many keys'));

        if (isIndexError) {
            console.warn('⚠️  Warning: Index/key issue detected, but continuing...');
            
            // Try to ensure the new table exists even if sync failed
            try {
                await sequelize.query(`
                    CREATE TABLE IF NOT EXISTS \`financial_ledger\` (
                        \`id\`           INT            NOT NULL AUTO_INCREMENT,
                        \`date\`         DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        \`type\`         VARCHAR(20)    NOT NULL,
                        \`reference_id\` INT            NULL,
                        \`reference_no\` VARCHAR(100)   NULL,
                        \`customer_id\`  INT            NOT NULL,
                        \`ref_id\`       INT            NULL,
                        \`route_id\`     INT            NULL,
                        \`debit\`        DECIMAL(15, 4) NOT NULL DEFAULT 0.0000,
                        \`credit\`       DECIMAL(15, 4) NOT NULL DEFAULT 0.0000,
                        \`balance\`      DECIMAL(15, 4) NOT NULL DEFAULT 0.0000,
                        \`description\`  VARCHAR(255)   NULL,
                        \`created_at\`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        \`updated_at\`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        PRIMARY KEY (\`id\`)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
                `);
                console.log('✅ Manually created financial_ledger table after sync error');
            } catch (innerErr) {
                console.warn('⚠️  Manual table creation failed:', innerErr.message);
            }

            await seedFirstUserAsSuperAdmin();
            startServer();
        } else {
            console.error('❌ Unable to connect to database:', error);
            process.exit(1);
        }
    });

const exitHandler = () => {
    if (server) {
        server.close(() => {
            console.log('Server closed');
            process.exit(1);
        });
    } else {
        process.exit(1);
    }
};

const unexpectedErrorHandler = (error) => {
    console.error('Unexpected error:', error);
    exitHandler();
};

process.on('uncaughtException', unexpectedErrorHandler);
process.on('unhandledRejection', unexpectedErrorHandler);

process.on('SIGTERM', () => {
    console.log('SIGTERM received');
    if (server) {
        server.close();
    }
});
