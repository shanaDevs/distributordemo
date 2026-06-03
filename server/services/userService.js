const { sequelize, Sequelize } = require('../config/database');
const { User, UserRole, Role, Permission, RolePermission, Ref } = require('../models');

async function ensureSequencesTable() {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS sequences (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(50) NOT NULL UNIQUE,
            current_value INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
}

async function getNextUserCode() {
    await ensureSequencesTable();
    await sequelize.query(
        'INSERT INTO sequences (name, current_value) VALUES (?, 0) ON DUPLICATE KEY UPDATE name = name',
        { replacements: ['user_code'] }
    );
    await sequelize.query(
        'UPDATE sequences SET current_value = current_value + 1 WHERE name = ?',
        { replacements: ['user_code'] }
    );
    const [[seq]] = await sequelize.query(
        'SELECT current_value FROM sequences WHERE name = ?',
        { replacements: ['user_code'] }
    );
    const value = (seq && seq.current_value) || 1;
    return 'USR' + String(value).padStart(5, '0');
}

async function listUsers({ page = 1, limit = 20, status, search } = {}) {
    const where = {};
    if (status) where.status = status;
    if (search) {
        const { Op } = Sequelize;
        where[Op.or] = [
            sequelize.where(sequelize.fn('LOWER', sequelize.col('name')), { [Op.like]: `%${search.toLowerCase()}%` }),
            sequelize.where(sequelize.fn('LOWER', sequelize.col('email')), { [Op.like]: `%${search.toLowerCase()}%` }),
            sequelize.where(sequelize.col('user_code'), { [Op.like]: `%${search}%` }),
        ];
    }
    const offset = (page - 1) * limit;
    const { count, rows } = await User.findAndCountAll({
        where,
        limit,
        offset,
        include: [
            { model: UserRole, as: 'userRole', include: [{ model: Role, as: 'roleRef', attributes: ['id', 'name'] }] },
            { model: Ref, as: 'ref', attributes: ['id', 'name', 'mobile'] },
            { model: require('../models').PayrollSettings, as: 'payrollSettings', attributes: ['designation'] }
        ],
        order: [['id', 'DESC']],
    });
    return { items: rows, total: count, page, limit, totalPages: Math.ceil(count / limit) };
}

async function getUserById(id) {
    return User.findByPk(id, {
        include: [{
            model: UserRole,
            as: 'userRole',
            include: [{
                model: Role,
                as: 'roleRef',
                attributes: ['id', 'name'],
                include: [{ model: Permission, as: 'permissions', through: { attributes: [] }, attributes: ['id', 'resource', 'action'] }],
            }],
        }, { model: Ref, as: 'ref', attributes: ['id', 'name', 'mobile'] }],
    });
}

async function createUser(data) {
    const userCode = await getNextUserCode();
    const user = await User.create({
        name: data.name,
        email: data.email,
        mobile: data.mobile || data.phone,
        password: data.password,
        address: data.address || null,
        designation: data.designation || null,
        status: data.status || 'Active',
        userCode,
        refId: data.refId != null ? Number(data.refId) : null,
    });
    if (data.roleId) {
        const [ur] = await UserRole.findOrCreate({
            where: { userId: user.id },
            defaults: { userId: user.id, roleId: data.roleId, role: 'user' },
        });
        if (ur && !ur.roleId) await ur.update({ roleId: data.roleId });
    } else {
        await UserRole.findOrCreate({
            where: { userId: user.id },
            defaults: { userId: user.id, role: 'user' },
        });
    }
    return getUserById(user.id);
}

async function updateUser(id, data) {
    const user = await User.findByPk(id);
    if (!user) return null;
    const upd = {};
    if (data.name !== undefined) upd.name = data.name;
    if (data.email !== undefined) upd.email = data.email;
    if (data.mobile !== undefined) upd.mobile = data.mobile;
    if (data.phone !== undefined) upd.mobile = data.phone;
    if (data.address !== undefined) upd.address = data.address;
    if (data.designation !== undefined) upd.designation = data.designation;
    if (data.status !== undefined) upd.status = data.status;
    if (data.password !== undefined && data.password) upd.password = data.password;
    if (data.refId !== undefined) {
        upd.refId = (data.refId === null || data.refId === '') ? null : Number(data.refId);
    }
    await user.update(upd);
    if (data.roleId !== undefined) {
        const ur = await UserRole.findOne({ where: { userId: id } });
        if (ur) await ur.update({ roleId: data.roleId });
    }
    return getUserById(id);
}

async function softDeleteUser(id) {
    const user = await User.findByPk(id);
    if (!user) return null;
    await user.destroy();
    return user;
}

async function getSummary() {
    const active = await User.count({ where: { status: 'Active' } });
    const total = await User.count();
    return { activeUsers: active, totalUsers: total };
}

/**
 * Update permissions for a user by assigning a custom role with the given permissions.
 * Body: { permissions: [{ resource, action }, ...] }
 */
async function updateUserPermissions(userId, permissions) {
    const user = await User.findByPk(userId, {
        include: [{ model: UserRole, as: 'userRole' }],
    });
    if (!user) return null;
    const customRoleName = `custom_user_${userId}`;
    let [role] = await Role.findOrCreate({
        where: { name: customRoleName },
        defaults: { name: customRoleName, description: `Custom permissions for user ${userId}` },
    });
    const permList = Array.isArray(permissions) ? permissions : [];
    const permissionIds = [];
    for (const p of permList) {
        if (!p || !p.resource || !p.action) continue;
        const [perm] = await Permission.findOrCreate({
            where: { resource: p.resource, action: p.action },
            defaults: { resource: p.resource, action: p.action },
        });
        permissionIds.push(perm.id);
    }
    await RolePermission.destroy({ where: { roleId: role.id } });
    for (const permId of permissionIds) {
        await RolePermission.create({ roleId: role.id, permissionId: permId });
    }
    const ur = await UserRole.findOne({ where: { userId: userId } });
    if (ur) await ur.update({ roleId: role.id });
    return getUserById(userId);
}

module.exports = {
    getNextUserCode,
    listUsers,
    getUserById,
    createUser,
    updateUser,
    softDeleteUser,
    getSummary,
    updateUserPermissions,
};
