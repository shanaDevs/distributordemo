const { sequelize } = require('../config/database');
const { Role, Permission, RolePermission, UserRole } = require('../models');

const RESOURCES = ['users', 'products', 'categories', 'warehouses', 'purchase_orders', 'grn', 'stock'];
const ACTIONS = ['create', 'read', 'update', 'delete'];

async function seed() {
    for (const resource of RESOURCES) {
        for (const action of ACTIONS) {
            await Permission.findOrCreate({
                where: { resource, action },
                defaults: { resource, action }
            });
        }
    }

    const allPermissionIds = (await Permission.findAll({ where: { deletedAt: null }, attributes: ['id'] })).map(p => p.id);

    const roleNames = ['super_admin', 'admin', 'user'];
    for (const name of roleNames) {
        const [role] = await Role.findOrCreate({
            where: { name },
            defaults: { name, description: `${name} role` }
        });

        if (name === 'super_admin' || name === 'admin') {
            for (const permId of allPermissionIds) {
                await RolePermission.findOrCreate({
                    where: { roleId: role.id, permissionId: permId },
                    defaults: { roleId: role.id, permissionId: permId }
                });
            }
        }
        if (name === 'user') {
            const readOnly = (await Permission.findAll({
                where: { action: 'read', deletedAt: null },
                attributes: ['id']
            })).map(p => p.id);
            for (const permId of readOnly) {
                await RolePermission.findOrCreate({
                    where: { roleId: role.id, permissionId: permId },
                    defaults: { roleId: role.id, permissionId: permId }
                });
            }
        }
    }

    const roleByName = {};
    for (const r of await Role.findAll({ where: { deletedAt: null } })) {
        roleByName[r.name] = r.id;
    }
    const userRoles = await UserRole.findAll({ where: { roleId: null }, attributes: ['id', 'role'] });
    for (const ur of userRoles) {
        const roleId = ur.role && roleByName[ur.role];
        if (roleId) await ur.update({ roleId });
    }

    await sequelize.query("INSERT IGNORE INTO sequences (name, current_value) VALUES ('po_number', 0), ('grn_number', 0)");
    console.log('✅ Roles and permissions seeded');
}

module.exports = seed;
