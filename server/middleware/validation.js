const { body } = require('express-validator');

const registerValidation = [
    body('name')
        .trim()
        .notEmpty().withMessage('Name is required')
        .isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters'),
    body('email')
        .trim()
        .notEmpty().withMessage('Email is required')
        .isEmail().withMessage('Please provide a valid email address'),
    body('mobile')
        .trim()
        .notEmpty().withMessage('Mobile number is required')
        .isLength({ min: 10, max: 20 }).withMessage('Mobile number must be between 10 and 20 characters'),
    body('password')
        .notEmpty().withMessage('Password is required')
        .isLength({ min: 6 }).withMessage('Password must be at least 6 characters long')
];

const loginValidation = [
    body('email')
        .trim()
        .notEmpty().withMessage('Email is required')
        .isEmail().withMessage('Please provide a valid email address'),
    body('password')
        .notEmpty().withMessage('Password is required')
];

const verifyEmailValidation = [
    body('email')
        .trim()
        .notEmpty().withMessage('Email is required')
        .isEmail().withMessage('Please provide a valid email address'),
    body('otp')
        .trim()
        .notEmpty().withMessage('OTP is required')
        .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
        .isNumeric().withMessage('OTP must contain only numbers')
];

const resendOTPValidation = [
    body('email')
        .trim()
        .notEmpty().withMessage('Email is required')
        .isEmail().withMessage('Please provide a valid email address')
];

const forgotPasswordValidation = [
    body('email')
        .trim()
        .notEmpty().withMessage('Email is required')
        .isEmail().withMessage('Please provide a valid email address')
];

const resetPasswordValidation = [
    body('email')
        .trim()
        .notEmpty().withMessage('Email is required')
        .isEmail().withMessage('Please provide a valid email address'),
    body('otp')
        .trim()
        .notEmpty().withMessage('OTP is required')
        .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
        .isNumeric().withMessage('OTP must contain only numbers'),
    body('newPassword')
        .notEmpty().withMessage('New password is required')
        .isLength({ min: 6 }).withMessage('Password must be at least 6 characters long')
];

const transactionValidation = [
    body('categoryId')
        .notEmpty().withMessage('Category is required')
        .isInt().withMessage('Category ID must be a valid integer'),
    body('type')
        .notEmpty().withMessage('Type is required')
        .isIn(['income', 'expense']).withMessage('Type must be either income or expense'),
    body('amount')
        .notEmpty().withMessage('Amount is required')
        .isFloat({ min: 0.01 }).withMessage('Amount must be a positive number'),
    body('date')
        .optional()
        .isISO8601().withMessage('Date must be a valid date (YYYY-MM-DD)'),
    body('remark')
        .optional()
        .trim()
        .isLength({ max: 1000 }).withMessage('Remark must not exceed 1000 characters')
];

const updateTransactionValidation = [
    body('categoryId')
        .optional()
        .isInt().withMessage('Category ID must be a valid integer'),
    body('type')
        .optional()
        .isIn(['income', 'expense']).withMessage('Type must be either income or expense'),
    body('amount')
        .optional()
        .isFloat({ min: 0.01 }).withMessage('Amount must be a positive number'),
    body('date')
        .optional()
        .isISO8601().withMessage('Date must be a valid date (YYYY-MM-DD)'),
    body('remark')
        .optional()
        .trim()
        .isLength({ max: 1000 }).withMessage('Remark must not exceed 1000 characters')
];

module.exports = {
    registerValidation,
    loginValidation,
    verifyEmailValidation,
    resendOTPValidation,
    forgotPasswordValidation,
    resetPasswordValidation,
    transactionValidation,
    updateTransactionValidation
};

