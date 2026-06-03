const userService = require('../services/userService');

async function list(req, res) {
    try {
        const { page, limit, status, search } = req.query;
        const result = await userService.listUsers({
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
            status: status || undefined,
            search: search || undefined,
        });
        result.items = (result.items || []).map(normalizeUser);
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('User list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list users' });
    }
}

function normalizeUser(user) {
    if (!user) return null;
    const j = user.toJSON ? user.toJSON() : user;
    const ur = user.userRole || j.userRole;
    const roleRef = ur?.roleRef || ur?.role;
    const roleId = ur?.roleId ?? roleRef?.id;
    const roleName = roleRef?.name ?? ur?.role;
    const permissions = (roleRef && roleRef.permissions)
        ? roleRef.permissions.map((p) => ({ resource: p.resource, action: p.action }))
        : [];
    const name = j.name || '';
    const parts = name.trim().split(/\s+/);
    const firstName = parts[0] || '';
    const lastName = parts.slice(1).join(' ') || '';
    return {
        id: j.id,
        name: j.name,
        email: j.email,
        mobile: j.mobile,
        address: j.address,
        designation: j.designation,
        status: j.status,
        userCode: j.user_code,
        firstName,
        lastName,
        userName: j.email || name || 'user',
        phone: j.mobile || '',
        roleId,
        role: roleName ? { id: roleId, name: roleName } : null,
        permissions,
        refId: j.ref_id ?? j.refId ?? null,
        ref: j.ref ? { id: j.ref.id, name: j.ref.name, mobile: j.ref.mobile } : null,
        createdAt: j.createdAt,
        updatedAt: j.updatedAt,
    };
}

async function getById(req, res) {
    try {
        const user = await userService.getUserById(req.params.id);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });
        return res.json({ success: true, data: normalizeUser(user) });
    } catch (e) {
        console.error('User get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get user' });
    }
}

async function create(req, res) {
    try {
        const user = await userService.createUser(req.body);
        return res.status(201).json({ success: true, data: normalizeUser(user) });
    } catch (e) {
        console.error('User create error:', e);
        if (e.name === 'SequelizeUniqueConstraintError') {
            return res.status(400).json({ success: false, message: 'Email or user code already exists' });
        }
        return res.status(500).json({ success: false, message: e.message || 'Failed to create user' });
    }
}

async function update(req, res) {
    try {
        const user = await userService.updateUser(req.params.id, req.body);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });
        return res.json({ success: true, data: normalizeUser(user) });
    } catch (e) {
        console.error('User update error:', e);
        if (e.name === 'SequelizeUniqueConstraintError') {
            return res.status(400).json({ success: false, message: 'Email already exists' });
        }
        return res.status(500).json({ success: false, message: e.message || 'Failed to update user' });
    }
}

async function remove(req, res) {
    try {
        const user = await userService.softDeleteUser(req.params.id);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });
        return res.json({ success: true, message: 'User deleted' });
    } catch (e) {
        console.error('User delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete user' });
    }
}

async function summary(req, res) {
    try {
        const data = await userService.getSummary();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('User summary error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get summary' });
    }
}

async function updatePermissions(req, res) {
    try {
        let permissions = req.body?.permissions;
        if (!Array.isArray(permissions)) {
            return res.status(400).json({ success: false, message: 'permissions array is required' });
        }
        // When a user edits their own permissions, always keep users.read and users.update
        // so they cannot lock themselves out of the user management page.
        const selfEdit = Number(req.params.id) === req.userId;
        if (selfEdit) {
            const key = (r, a) => `${r}:${a}`;
            const set = new Set(permissions.map((p) => key(p.resource, p.action)));
            set.add('users:read');
            set.add('users:update');
            permissions = Array.from(set).map((k) => {
                const [resource, action] = k.split(':');
                return { resource, action };
            });
        }
        const user = await userService.updateUserPermissions(req.params.id, permissions);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });
        return res.json({ success: true, data: normalizeUser(user) });
    } catch (e) {
        console.error('User update permissions error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to update permissions' });
    }
}

module.exports = { list, getById, create, update, remove, summary, updatePermissions };
