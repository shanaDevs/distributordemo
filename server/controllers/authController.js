const { User, UserRole } = require('../models');
const { generateToken } = require('../utils/jwt');
const { validationResult } = require('express-validator');
const { sendOTPEmail, sendPasswordResetOTP } = require('../utils/emailService');

const register = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
        }

        const { name, email, mobile, password } = req.body;

        // Check if user already exists
        const existingUser = await User.findOne({ where: { email } });
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'User with this email already exists'
            });
        }

        // Generate 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

        const isFirstUser = (await User.count()) === 0;

        const user = await User.create({
            name,
            email,
            mobile,
            password,
            emailVerified: isFirstUser ? true : false,
            emailVerificationOTP: isFirstUser ? null : otp,
            emailVerificationOTPExpiry: isFirstUser ? null : otpExpiry,
        });

        await UserRole.create({
            userId: user.id,
            role: isFirstUser ? 'super_admin' : 'user',
        });

        if (!isFirstUser) {
            const emailSent = await sendOTPEmail({ name, email }, otp);
            if (!emailSent) {
                console.error('Failed to send OTP email, but user created');
            }
        }

        res.status(201).json({
            success: true,
            message: isFirstUser
                ? 'Admin account created successfully! You can log in immediately.'
                : 'Registration successful! Please check your email for the verification code.',
            data: {
                email: user.email,
                requiresVerification: !isFirstUser,
            },
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({
            success: false,
            message: 'Error registering user',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const login = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
        }

        const { email, password } = req.body;

        // Find user with role and associated ref record
        const { Role, Ref, UserRole: UR } = require('../models');
        const user = await User.findOne({ 
            where: { email },
            include: [
                { 
                    model: UR, 
                    as: 'userRole', 
                    include: [{ model: Role, as: 'roleRef', attributes: ['name'] }] 
                },
                { model: Ref, as: 'ref' }
            ]
        });
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        // Comprehensive check for agent record integrity
        const roleName = (user.userRole?.roleRef?.name || user.userRole?.role || '').toLowerCase();
        const isAgent = roleName.includes('ref') || roleName.includes('agent');

        if (isAgent) {
            // Perform a direct database lookup to ensure the Ref record actually exists
            if (!user.refId) {
                return res.status(403).json({
                    success: false,
                    message: 'Agent link missing. Please contact administration.'
                });
            }
            
            const activeRef = await Ref.findByPk(user.refId);
            if (!activeRef) {
                return res.status(403).json({
                    success: false,
                    message: 'Your Referral Agent profile could not be found in the system. Access denied.'
                });
            }
        }

        // Check if email is verified
        console.log(`[Login] Checking verification for ${user.email}: verified=${user.emailVerified}`);
        
        if (user.emailVerified === false || user.emailVerified === 0 || !user.emailVerified) {
            console.log(`[Login] Blocking unverified user: ${user.email}`);
            return res.status(403).json({
                success: false,
                message: 'Please verify your email address before signing in. Check your inbox for the verification link.',
                requiresVerification: true,
                email: user.email
            });
        }

        // Check password
        const isPasswordValid = await user.comparePassword(password);
        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        // Update last session timestamp
        await user.update({ lastSessionAt: new Date() });

        // Generate token
        const token = generateToken(user.id, 'user');

        res.json({
            success: true,
            message: 'Login successful',
            data: {
                user: user.toJSON(),
                token
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Error logging in',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const getProfile = async (req, res) => {
    try {
        const { Ref, UserRole, Role } = require('../models');
        const user = await User.findByPk(req.userId, {
            include: [
                { 
                    model: UserRole, 
                    as: 'userRole', 
                    include: [{ model: Role, as: 'roleRef', attributes: ['name', 'displayName'] }] 
                },
                { model: Ref, as: 'ref' }
            ]
        });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Real-time check for agent record integrity
        const roleName = (user.userRole?.roleRef?.name || user.userRole?.role || '').toLowerCase();
        const isAgent = roleName.includes('ref') || roleName.includes('agent');

        if (isAgent) {
            // Re-verify the Ref record exists in the primary table
            const activeRef = user.refId ? await Ref.findByPk(user.refId) : null;
            if (!activeRef) {
                return res.status(403).json({
                    success: false,
                    message: 'Your Referral Agent profile is no longer active.'
                });
            }
        }

        res.json({
            success: true,
            data: user.toJSON()
        });
    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching profile',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const verifyEmail = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
        }

        const { email, otp } = req.body;

        // Find user
        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Check if already verified
        if (user.emailVerified) {
            return res.status(400).json({
                success: false,
                message: 'Email already verified'
            });
        }

        // Check if OTP exists
        if (!user.emailVerificationOTP) {
            return res.status(400).json({
                success: false,
                message: 'No verification code found. Please request a new one.'
            });
        }

        // Check if OTP matches
        if (user.emailVerificationOTP !== otp) {
            return res.status(400).json({
                success: false,
                message: 'Invalid verification code'
            });
        }

        // Check if OTP is expired
        if (new Date() > new Date(user.emailVerificationOTPExpiry)) {
            return res.status(400).json({
                success: false,
                message: 'Verification code has expired. Please request a new one.'
            });
        }

        // Verify email and clear OTP
        await user.update({
            emailVerified: true,
            emailVerificationOTP: null,
            emailVerificationOTPExpiry: null
        });

        // Generate token
        const token = generateToken(user.id, 'user');

        res.json({
            success: true,
            message: 'Email verified successfully',
            data: {
                user: user.toJSON(),
                token
            }
        });
    } catch (error) {
        console.error('Email verification error:', error);
        res.status(500).json({
            success: false,
            message: 'Error verifying email',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const resendOTP = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
        }

        const { email } = req.body;

        // Find user
        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Check if already verified
        if (user.emailVerified) {
            return res.status(400).json({
                success: false,
                message: 'Email already verified'
            });
        }

        // Generate new 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

        // Update user with new OTP
        await user.update({
            emailVerificationOTP: otp,
            emailVerificationOTPExpiry: otpExpiry
        });

        // Send OTP email
        const emailSent = await sendOTPEmail({ name: user.name, email: user.email }, otp);
        if (!emailSent) {
            return res.status(500).json({
                success: false,
                message: 'Failed to send verification email. Please try again later.'
            });
        }

        res.json({
            success: true,
            message: 'Verification code sent to your email'
        });
    } catch (error) {
        console.error('Resend OTP error:', error);
        res.status(500).json({
            success: false,
            message: 'Error sending verification code',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const forgotPassword = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
        }

        const { email } = req.body;

        // Find user
        const user = await User.findOne({ where: { email } });
        if (!user) {
            // Don't reveal if user exists or not for security
            return res.json({
                success: true,
                message: 'If an account with that email exists, a password reset code has been sent.'
            });
        }

        // Generate new 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

        // Update user with new password reset OTP
        await user.update({
            passwordResetOTP: otp,
            passwordResetOTPExpiry: otpExpiry
        });

        // Send password reset OTP email
        const emailSent = await sendPasswordResetOTP({ name: user.name, email: user.email }, otp);
        if (!emailSent) {
            return res.status(500).json({
                success: false,
                message: 'Failed to send password reset email. Please try again later.'
            });
        }

        res.json({
            success: true,
            message: 'If an account with that email exists, a password reset code has been sent.'
        });
    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({
            success: false,
            message: 'Error processing password reset request',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const resetPassword = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
        }

        const { email, otp, newPassword } = req.body;

        // Find user
        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Check if OTP exists
        if (!user.passwordResetOTP) {
            return res.status(400).json({
                success: false,
                message: 'No password reset code found. Please request a new one.'
            });
        }

        // Check if OTP matches
        if (user.passwordResetOTP !== otp) {
            return res.status(400).json({
                success: false,
                message: 'Invalid verification code'
            });
        }

        // Check if OTP is expired
        if (new Date() > new Date(user.passwordResetOTPExpiry)) {
            return res.status(400).json({
                success: false,
                message: 'Password reset code has expired. Please request a new one.'
            });
        }

        // Update password, clear OTP, and verify email (since they've proven ownership)
        await user.update({
            password: newPassword,
            passwordResetOTP: null,
            passwordResetOTPExpiry: null,
            emailVerified: true // Verify email since they've proven ownership via OTP
        });

        res.json({
            success: true,
            message: 'Password reset successfully. Your email has also been verified. You can now login with your new password.'
        });
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({
            success: false,
            message: 'Error resetting password',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

module.exports = {
    register,
    login,
    getProfile,
    verifyEmail,
    resendOTP,
    forgotPassword,
    resetPassword
};

