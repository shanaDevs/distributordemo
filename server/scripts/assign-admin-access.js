/**
 * Assign full access (all permissions) to admin and super_admin roles,
 * and link all users with role = 'admin' or 'super_admin' to the corresponding Role.
 * Run from server dir: node scripts/assign-admin-access.js
 */
require('dotenv').config();
const { sequelize } = require('../config/database');
const { Role, Permission, RolePermission, UserRole } = require('../models');

const ACTIONS = ['create', 'read', 'update', 'delete'];
// All resources used in the app (routes, seeds, user detail matrix, etc.)
const RESOURCES = [
    'users', 'products', 'categories', 'warehouses', 'purchase_orders', 'grn', 'stock',
    'customers', 'routes', 'sales_orders'
];

async function main() {
    try {
        await sequelize.authenticate();
        console.log('Database connected.\n');

        // 1. Ensure all permissions exist (every resource × action)
        for (const resource of RESOURCES) {
            for (const action of ACTIONS) {
                await Permission.findOrCreate({
                    where: { resource, action },
                    defaults: { resource, action }
                });
            }
        }
        // Get ALL permissions from DB (so admin has every permission that exists)
        const allPerms = await Permission.findAll({ attributes: ['id'] });
        const allPermissionIds = allPerms.map(p => p.id);
        console.log(`Found/created ${allPermissionIds.length} permissions.`);

        // 2. Ensure admin and super_admin roles exist and have ALL permissions
        for (const name of ['super_admin', 'admin']) {
            const [role] = await Role.findOrCreate({
                where: { name },
                defaults: { name, description: `${name} role` }
            });
            for (const permId of allPermissionIds) {
                await RolePermission.findOrCreate({
                    where: { roleId: role.id, permissionId: permId },
                    defaults: { roleId: role.id, permissionId: permId }
                });
            }
            console.log(`Role "${name}" (id=${role.id}) has all ${allPermissionIds.length} permissions.`);
        }

        // 3. Link all user_roles with role = 'admin' or 'super_admin' to the corresponding Role
        const [adminRole] = await Role.findOrCreate({ where: { name: 'admin' }, defaults: { name: 'admin' } });
        const [superAdminRole] = await Role.findOrCreate({ where: { name: 'super_admin' }, defaults: { name: 'super_admin' } });

        const adminUserRoles = await UserRole.findAll({ where: { role: 'admin' } });
        const superAdminUserRoles = await UserRole.findAll({ where: { role: 'super_admin' } });

        for (const ur of adminUserRoles) {
            await ur.update({ roleId: adminRole.id });
        }
        for (const ur of superAdminUserRoles) {
            await ur.update({ roleId: superAdminRole.id });
        }

        console.log(`Updated ${adminUserRoles.length} user(s) with role "admin" to use Role id=${adminRole.id}.`);
        console.log(`Updated ${superAdminUserRoles.length} user(s) with role "super_admin" to use Role id=${superAdminRole.id}.`);

        console.log('\n✅ Admin and super_admin now have access to all permissions.');
        process.exit(0);
    } catch (err) {
        console.error('Error:', err);
        process.exit(1);
    }
}

main();
