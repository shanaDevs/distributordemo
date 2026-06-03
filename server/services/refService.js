const { Op } = require('sequelize');
const { Ref } = require('../models');

async function listRefs(params = {}) {
    const { page = 1, limit = 100, search } = params;
    const { Customer, Warehouse } = require('../models');
    const where = {};
    if (search && search.trim()) {
        const term = `%${search.trim()}%`;
        where[Op.or] = [
            { name: { [Op.like]: term } },
            { mobile: { [Op.like]: term } },
            { email: { [Op.like]: term } },
        ];
    }
    const { count, rows } = await Ref.findAndCountAll({
        where,
        limit: Math.min(Number(limit) || 500, 500),
        offset: ((Number(page) || 1) - 1) * (Number(limit) || 100),
        order: [['name', 'ASC']],
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: require('../models').PayrollSettings, as: 'payrollSettings', attributes: ['designation'] }
        ]
    });
    const totalPages = Math.ceil(count / (Number(limit) || 100)) || 1;
    return { items: rows, total: count, totalPages };
}

async function getRefById(id) {
    const { Customer, Warehouse } = require('../models');
    return Ref.findByPk(id, {
        include: [
            { model: Customer, as: 'customers' },
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] }
        ]
    });
}

async function createRef(data) {
    const { User } = require('../models');
    const crypto = require('crypto');
    const { sendRefWelcomeEmail } = require('../utils/emailService');
    const { sendRefWelcomeSMS } = require('../utils/smsService');
    
    // 1. Create the Ref entity
    const ref = await Ref.create({
        name: data.name,
        mobile: data.mobile || null,
        email: data.email || null,
        address: data.address || null,
        notes: data.notes || null,
    });

    // 2. If email or mobile is provided, create a User account for the Ref portal
    if (data.email || data.mobile) {
        try {
            // Generate a random 8-character password
            const password = crypto.randomBytes(4).toString('hex');
            
            // Check if user already exists (by email primarily, or mobile)
            let existingUser = null;
            if (data.email) {
                existingUser = await User.findOne({ where: { email: data.email } });
            }
            
            if (!existingUser) {
                // Generate 6-digit OTP for verification
                const otp = Math.floor(100000 + Math.random() * 900000).toString();
                const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

                const user = await User.create({
                    name: data.name,
                    email: data.email || `${data.mobile}@ref.com`,
                    mobile: data.mobile || '0000000000',
                    password: password,
                    status: 'Active',
                    refId: ref.id,
                    emailVerified: false, // Must verify first
                    emailVerificationOTP: otp,
                    emailVerificationOTPExpiry: otpExpiry,
                });

                // 2.1. Assign 'ref' role to the new user
                const { UserRole, Role } = require('../models');
                const refRole = await Role.findOne({ where: { name: 'ref' } });
                if (refRole) {
                    await UserRole.upsert({
                        userId: user.id,
                        roleId: refRole.id,
                        role: 'ref'
                    });
                }

                // 3. Send notifications
                if (data.email) {
                    await sendRefWelcomeEmail(user, password, otp);
                }
                
                if (data.mobile) {
                    await sendRefWelcomeSMS(user, password);
                }
            } else {
                // Link existing user to this ref if not already linked
                if (!existingUser.refId) {
                    await existingUser.update({ refId: ref.id });
                }
            }
        } catch (error) {
            console.error('Error creating user for Ref:', error);
        }
    }

    return ref;
}

async function updateRef(id, data) {
    const ref = await Ref.findByPk(id);
    if (!ref) return null;
    await ref.update({
        name: data.name !== undefined ? data.name : ref.name,
        mobile: data.mobile !== undefined ? data.mobile : ref.mobile,
        email: data.email !== undefined ? data.email : ref.email,
        address: data.address !== undefined ? data.address : ref.address,
        notes: data.notes !== undefined ? data.notes : ref.notes,
    });
    return ref;
}

async function deleteRef(id) {
    const ref = await Ref.findByPk(id);
    if (!ref) return null;
    await ref.destroy();
    return ref;
}

async function sendRefWelcomeCredentials(refId) {
    const crypto = require('crypto');
    const { User, UserRole, Role } = require('../models');
    const { sendRefWelcomeEmail } = require('../utils/emailService');
    const { sendRefWelcomeSMS } = require('../utils/smsService');

    const ref = await Ref.findByPk(refId);
    if (!ref) {
        const err = new Error('Ref not found');
        err.status = 404;
        throw err;
    }

    const email = ref.email?.trim();
    if (!email) {
        const err = new Error('Ref has no email address. Add an email first.');
        err.status = 400;
        throw err;
    }

    const password = crypto.randomBytes(4).toString('hex');
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);
    const portalUrl = 'https://piliyandala-salesforce.server.dartcodes.com';

    let user = await User.findOne({ where: { refId: ref.id } });
    if (!user) {
        user = await User.findOne({ where: { email } });
    }

    if (user) {
        await user.update({
            name: ref.name,
            email,
            mobile: ref.mobile || user.mobile || '0000000000',
            password,
            refId: ref.id,
            emailVerified: false,
            emailVerificationOTP: otp,
            emailVerificationOTPExpiry: otpExpiry,
        });
    } else {
        user = await User.create({
            name: ref.name,
            email,
            mobile: ref.mobile || '0000000000',
            password,
            status: 'Active',
            refId: ref.id,
            emailVerified: false,
            emailVerificationOTP: otp,
            emailVerificationOTPExpiry: otpExpiry,
        });
    }

    const refRole = await Role.findOne({ where: { name: 'ref' } });
    if (refRole) {
        await UserRole.upsert({
            userId: user.id,
            roleId: refRole.id,
            role: 'ref',
        });
    }

    const sent = await sendRefWelcomeEmail(user, password, otp, portalUrl);
    if (!sent) {
        const err = new Error('Failed to send email. Check SMTP configuration.');
        err.status = 503;
        throw err;
    }

    if (ref.mobile) {
        try {
            await sendRefWelcomeSMS(user, password);
        } catch (smsError) {
            console.error('Ref welcome SMS failed:', smsError);
        }
    }

    return { email: user.email, sent: true };
}

module.exports = {
    listRefs,
    getRefById,
    createRef,
    updateRef,
    deleteRef,
    sendRefWelcomeCredentials,
};
