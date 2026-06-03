require('dotenv').config();

const config = {
    port: process.env.PORT || 3000,
    nodeEnv: process.env.NODE_ENV || 'development',
    ai: {
        llmApiKey: process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '',
        llmModel: process.env.LLM_MODEL || 'gpt-4o',
        maxCompletionTokens: process.env.MAX_COMPLETION_TOKENS || 4000,
    },
    jwt: {
        secret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production',
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    },
    upload: {
        dir: process.env.UPLOAD_DIR || 'uploads',
        maxFileSize: parseInt(process.env.MAX_FILE_SIZE, 10) || 5242880, // 5MB
    },
    currency: {
        default: process.env.CURRENCY || 'LKR',
    },
    email: {
        smtp: {
            host: process.env.SMTP_HOST || 'smtp.gmail.com',
            port: parseInt(process.env.SMTP_PORT, 10) || 587,
            secure: process.env.SMTP_SECURE === 'true',
            auth: {
                user: process.env.EMAIL_USER || process.env.SMTP_USER || 'expensemanagementservice@gmail.com',
                pass: process.env.EMAIL_PASS || process.env.SMTP_PASSWORD || 'ppav xjmn vodt xuni',
            },
        },
        from: process.env.EMAIL_FROM || 'usdgayan14@gmail.com',
        fromName: process.env.EMAIL_FROM_NAME || require('./company').emailFromName,
    },
};

module.exports = config;

