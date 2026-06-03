const express = require('express');
const router = express.Router();
const { User, UserRole, ROLE_LEVELS } = require('../models');
const { generateToken } = require('../utils/jwt');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { authenticate, requirePermission } = require('../middleware/auth');
const userController = require('../controllers/userController');
const authController = require('../controllers/authController');
const { verifyEmailValidation } = require('../middleware/validation');

function toClientUser(record, userRole) {
  const json = record.toJSON ? record.toJSON() : record;
  const name = json.name || '';
  const parts = name.trim().split(/\s+/);
  const firstName = parts[0] || 'User';
  const lastName = parts.slice(1).join(' ') || '';
  const roleEnum = userRole?.role;
  const roleRef = userRole?.roleRef;
  const roleName = roleRef?.name || roleEnum || 'user';
  const level = ROLE_LEVELS[roleName] ?? 10;
  const permissions = (roleRef && roleRef.permissions)
    ? roleRef.permissions.map(p => ({ resource: p.resource, action: p.action }))
    : [];
  return {
    ...json,
    firstName,
    lastName,
    userName: json.email || json.userName || name || 'user',
    phone: json.mobile || json.phone || '',
    userCode: json.userCode,
    address: json.address,
    status: json.status,
    refId: json.ref_id ?? json.refId ?? null,
    ref: json.ref ? { id: json.ref.id, name: json.ref.name, mobile: json.ref.mobile } : null,
    role: { name: roleName, level },
    permissions,
  };
}

const loginValidation = [
  body('identifier').trim().notEmpty().withMessage('Email or username is required'),
  body('password').notEmpty().withMessage('Password is required'),
];

router.post('/login', loginValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array(),
      });
    }

    const identifier = (req.body.identifier || '').trim().toLowerCase();
    const password = req.body.password;

    const user = await User.findOne({
      where: { email: identifier },
      include: [{
        model: UserRole,
        as: 'userRole',
        include: [{ model: require('../models').Role, as: 'roleRef', include: [{ model: require('../models').Permission, as: 'permissions', through: { attributes: [] } }] }],
      }],
    });

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    if (!user.emailVerified) {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email address before logging in',
        requiresVerification: true,
        isDoctor: false,
      });
    }

    const valid = await user.comparePassword(password);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // NEW: Robust check for agent record integrity
    const clientUser = toClientUser(user, user.userRole);
    const roleName = (clientUser.role?.name || '').toLowerCase();
    const isAgent = roleName.includes('ref') || roleName.includes('agent');

    if (isAgent) {
      const { Ref } = require('../models');
      const refId = user.refId || user.ref_id;
      const refRecord = refId ? await Ref.findByPk(refId) : null;
      
      if (!refRecord) {
        return res.status(403).json({
          success: false,
          message: 'Access Denied: Your Referral Agent profile is missing or inactive. Please contact administration.'
        });
      }
    }

    await user.update({ lastSessionAt: new Date() });

    const token = generateToken(user.id, 'user');

    return res.json({
      success: true,
      message: 'Login successful',
      data: { user: clientUser, accessToken: token, token },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Error logging in',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

router.post('/verify-email', verifyEmailValidation, authController.verifyEmail);

router.get('/me', authenticate, async (req, res) => {
  const user = req.user;
  const clientUser = toClientUser(user, user.userRole);
  
  // Real-time check for agent record integrity
  const roleName = (clientUser.role?.name || '').toLowerCase();
  const isAgent = roleName.includes('ref') || roleName.includes('agent');

  if (isAgent) {
    const { Ref } = require('../models');
    const refId = user.refId || user.ref_id;
    const refRecord = refId ? await Ref.findByPk(refId) : null;
    
    if (!refRecord) {
      return res.status(403).json({
        success: false,
        message: 'Your Referral Agent profile is no longer active.'
      });
    }
  }

  res.json({ success: true, data: clientUser });
});

router.get('/summary', authenticate, requirePermission('users', 'read'), userController.summary);
router.get('/', authenticate, requirePermission('users', 'read'), userController.list);
router.get('/:id', authenticate, requirePermission('users', 'read'), userController.getById);
router.post('/', authenticate, requirePermission('users', 'create'), userController.create);
router.put('/:id/permissions', authenticate, requirePermission('users', 'update'), userController.updatePermissions);
router.put('/:id', authenticate, requirePermission('users', 'update'), userController.update);
router.delete('/:id', authenticate, requirePermission('users', 'delete'), userController.remove);

router.post('/refresh-token', authenticate, async (req, res) => {
  const user = req.user;
  const clientUser = toClientUser(user, user.userRole);

  // Real-time check for agent record integrity
  const roleName = (clientUser.role?.name || '').toLowerCase();
  const isAgent = roleName.includes('ref') || roleName.includes('agent');

  if (isAgent) {
    const { Ref } = require('../models');
    const refId = user.refId || user.ref_id;
    const refRecord = refId ? await Ref.findByPk(refId) : null;
    
    if (!refRecord) {
      return res.status(403).json({
        success: false,
        message: 'Your Referral Agent profile is no longer active.'
      });
    }
  }

  const token = generateToken(user.id, 'user');
  res.json({ success: true, data: { accessToken: token, user: clientUser } });
});

router.post('/logout', (req, res) => {
  res.json({ success: true, message: 'Logged out' });
});

module.exports = router;
