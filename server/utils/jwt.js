const jwt = require('jsonwebtoken');

const generateToken = (userId, type = 'user') => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET is not configured. Please set it in your .env file.');
    }

    return jwt.sign(
        { userId, type },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
};

module.exports = { generateToken };

