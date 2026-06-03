const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const bcrypt = require('bcryptjs');

const User = sequelize.define('User', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    name: {
        type: DataTypes.STRING(100),
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [2, 100]
        }
    },
    email: {
        type: DataTypes.STRING(100),
        allowNull: false,
        unique: true,
        validate: {
            isEmail: true,
            notEmpty: true
        }
    },
    mobile: {
        type: DataTypes.STRING(20),
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    address: {
        type: DataTypes.STRING(500),
        allowNull: true
    },
    designation: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    status: {
        type: DataTypes.ENUM('Active', 'Deactive'),
        allowNull: false,
        defaultValue: 'Active'
    },
    userCode: {
        type: DataTypes.STRING(20),
        allowNull: true,
        unique: true,
        field: 'user_code'
    },
    password: {
        type: DataTypes.STRING(255),
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [6, 255]
        }
    },
    aiFeaturesEnabled: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        allowNull: false
    },
    aiFeaturesExpiryDate: {
        type: DataTypes.DATE,
        allowNull: true
    },
    aiFeatures: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: null
    },
    imageAnalysisLimit: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'image_analysis_limit',
        comment: 'Max image analyses per month. NULL = unlimited.'
    },
    lastSessionAt: {
        type: DataTypes.DATE,
        allowNull: true,
        comment: 'Last time the user logged in or had an active session'
    },
    lastReminderSentAt: {
        type: DataTypes.DATE,
        allowNull: true,
        comment: 'Last time a reminder email was sent to the user'
    },
    emailVerified: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        allowNull: false,
        field: 'email_verified',
        comment: 'Whether the user has verified their email address'
    },
    emailVerificationOTP: {
        type: DataTypes.STRING(6),
        allowNull: true,
        field: 'email_verification_otp',
        comment: 'OTP code for email verification'
    },
    emailVerificationOTPExpiry: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'email_verification_otp_expiry',
        comment: 'Expiry time for the email verification OTP'
    },
    passwordResetOTP: {
        type: DataTypes.STRING(6),
        allowNull: true,
        field: 'password_reset_otp',
        comment: 'OTP code for password reset'
    },
    passwordResetOTPExpiry: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'password_reset_otp_expiry',
        comment: 'Expiry time for the password reset OTP'
    },
    trackedAssetsAccess: {
        type: DataTypes.JSON,
        allowNull: true,
        field: 'tracked_assets_access',
        comment: 'Module section access: { categories, transactions, allocations, analytics }'
    },
    refId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'ref_id',
    }
}, {
    tableName: 'users',
    timestamps: true,
    paranoid: true,
    hooks: {
        beforeCreate: async (user) => {
            if (user.password) {
                user.password = await bcrypt.hash(user.password, 10);
            }
        },
        beforeUpdate: async (user) => {
            if (user.changed('password')) {
                user.password = await bcrypt.hash(user.password, 10);
            }
        }
    }
});

// Instance method to compare password
User.prototype.comparePassword = async function (candidatePassword) {
    return await bcrypt.compare(candidatePassword, this.password);
};

// Instance method to get user without sensitive fields
User.prototype.toJSON = function () {
    const values = { ...this.get() };
    delete values.password;
    delete values.emailVerificationOTP;
    delete values.emailVerificationOTPExpiry;
    delete values.passwordResetOTP;
    delete values.passwordResetOTPExpiry;
    return values;
};

module.exports = User;

