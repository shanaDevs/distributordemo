const jwt = require('jsonwebtoken');
const { User, UserRole, Role, Permission, RolePermission } = require('../models');

const authenticate = async (req, res, next) => {
    try {
        const token = req.header('Authorization')?.replace('Bearer ', '');

        if (!token) {
            return res.status(401).json({
                success: false,
                message: 'Access denied. No token provided.'
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await User.findByPk(decoded.userId, {
            include: [{
                model: UserRole,
                as: 'userRole',
                include: [{
                    model: Role,
                    as: 'roleRef',
                    include: [{ model: Permission, as: 'permissions', through: { attributes: [] } }]
                }]
            }],
        });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid token. User not found.'
            });
        }

        if (user.lastSessionAt) {
            const lastSession = new Date(user.lastSessionAt);
            const now = new Date();
            const minutesSinceLastSession = (now - lastSession) / (1000 * 60);

            if (minutesSinceLastSession > 10) {
                user.update({ lastSessionAt: now }).catch(err => {
                    console.error('Error updating lastSessionAt:', err);
                });
            }
        } else {
            user.update({ lastSessionAt: new Date() }).catch(err => {
                console.error('Error updating lastSessionAt:', err);
            });
        }

        req.user = user;
        req.userId = user.id;
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({
                success: false,
                message: 'Invalid token.'
            });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                success: false,
                message: 'Token expired.'
            });
        }
        res.status(500).json({
            success: false,
            message: 'Authentication error.',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const requireRole = (...roles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required.'
            });
        }

        const roleEnum = req.user.userRole?.role;
        const roleName = req.user.userRole?.roleRef?.name;
        const allowed = (roleEnum && roles.includes(roleEnum)) || (roleName && roles.includes(roleName));
        if (!allowed) {
            return res.status(403).json({
                success: false,
                message: 'Insufficient permissions.'
            });
        }

        next();
    };
};

/** Check permission by resource and action (create, read, update, delete). Use after authenticate. */
const requirePermission = (resource, action) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required.'
            });
        }

        const roleEnum = req.user.userRole?.role;
        const role = req.user.userRole?.roleRef;
        const roleName = role?.name?.toLowerCase();
        
        // Grant full access to super_admin and admin
        if (roleEnum === 'super_admin' || roleEnum === 'admin' || roleName === 'super admin' || roleName === 'admin') {
            return next();
        }

        if (!role) {
            return res.status(403).json({
                success: false,
                message: 'No role assigned.'
            });
        }

        const permissions = role.permissions || [];
        const hasPermission = permissions.some(
            p => p.resource === resource && p.action === action
        );
        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: `Permission denied: ${resource}.${action}`
            });
        }

        next();
    };
};

module.exports = { authenticate, requireRole, requirePermission };
