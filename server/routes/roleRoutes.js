const express = require('express');
const router = express.Router();
const { Role, Permission } = require('../models');
const { authenticate, requirePermission } = require('../middleware/auth');

router.get('/', authenticate, requirePermission('users', 'read'), async (req, res) => {
    try {
        const roles = await Role.findAll({
            include: [{ model: Permission, as: 'permissions', through: { attributes: [] }, attributes: ['id', 'resource', 'action'] }],
            order: [['id', 'ASC']],
        });
        return res.json({ success: true, data: roles });
    } catch (e) {
        console.error('Roles list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list roles' });
    }
});

module.exports = router;
