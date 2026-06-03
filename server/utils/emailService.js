const nodemailer = require('nodemailer');
const config = require('../config/config');
const COMPANY = require('../config/company');
const logger = require('../config/logger');

// Create reusable transporter object
let transporter = null;

const initializeEmailService = () => {
    try {
        // Only initialize if email credentials are provided
        if (!config.email.smtp.auth.user || !config.email.smtp.auth.pass) {
            logger.warn('Email service not configured. SMTP credentials missing.');
            return false;
        }

        transporter = nodemailer.createTransport({
            host: config.email.smtp.host,
            port: config.email.smtp.port,
            secure: config.email.smtp.secure,
            auth: {
                user: config.email.smtp.auth.user,
                pass: config.email.smtp.auth.pass,
            },
        });

        logger.info('Email service initialized successfully');
        return true;
    } catch (error) {
        logger.error('Failed to initialize email service:', error);
        return false;
    }
};

/**
 * Send a reminder email to a user about inactive session
 * @param {Object} user - User object with name and email
 * @param {Date} lastSessionAt - Last session date
 * @returns {Promise<boolean>} - Success status
 */
const sendInactiveSessionReminder = async (user, lastSessionAt) => {
    if (!transporter) {
        logger.warn('Email service not available. Cannot send reminder email.');
        return false;
    }

    try {
        const hoursSinceLastSession = Math.floor(
            (new Date() - new Date(lastSessionAt)) / (1000 * 60 * 60)
        );
        const daysSinceLastSession = Math.floor(hoursSinceLastSession / 24);

        const mailOptions = {
            from: `"${config.email.fromName}" <${config.email.from}>`,
            to: user.email,
            subject: `We Miss You! Come Back to ${COMPANY.name}`,
            html: `
                <!DOCTYPE html>
                <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <meta http-equiv="X-UA-Compatible" content="IE=edge">
                    <style>
                        * {
                            margin: 0;
                            padding: 0;
                            box-sizing: border-box;
                        }
                        body {
                            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
                            line-height: 1.7;
                            color: #2d3748;
                            background-color: #f7fafc;
                            padding: 20px;
                            -webkit-font-smoothing: antialiased;
                            -moz-osx-font-smoothing: grayscale;
                        }
                        .email-container {
                            max-width: 600px;
                            margin: 0 auto;
                            background-color: #ffffff;
                            border-radius: 12px;
                            overflow: hidden;
                            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.07), 0 10px 20px rgba(0, 0, 0, 0.05);
                        }
                        .header {
                            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                            color: white;
                            padding: 50px 30px;
                            text-align: center;
                            position: relative;
                        }
                        .header::before {
                            content: '';
                            position: absolute;
                            top: 0;
                            left: 0;
                            right: 0;
                            bottom: 0;
                            background: url('data:image/svg+xml,<svg width="60" height="60" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg"><g fill="none" fill-rule="evenodd"><g fill="%23ffffff" fill-opacity="0.1"><path d="M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z"/></g></g></svg>') repeat;
                            opacity: 0.1;
                        }
                        .header-content {
                            position: relative;
                            z-index: 1;
                        }
                        .header h1 {
                            font-size: 32px;
                            font-weight: 700;
                            margin-bottom: 10px;
                            letter-spacing: -0.5px;
                        }
                        .header .icon {
                            font-size: 48px;
                            margin-bottom: 15px;
                            display: block;
                        }
                        .header p {
                            font-size: 16px;
                            opacity: 0.95;
                            font-weight: 300;
                        }
                        .content {
                            padding: 50px 40px;
                            background-color: #ffffff;
                        }
                        .greeting {
                            font-size: 18px;
                            color: #4a5568;
                            margin-bottom: 25px;
                            font-weight: 500;
                        }
                        .highlight-box {
                            background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
                            border-left: 4px solid #f59e0b;
                            padding: 20px 25px;
                            border-radius: 8px;
                            margin: 30px 0;
                        }
                        .highlight-box strong {
                            color: #92400e;
                            font-size: 24px;
                            display: block;
                            margin-bottom: 5px;
                        }
                        .highlight-box .days {
                            color: #78350f;
                            font-size: 14px;
                        }
                        .last-session {
                            background-color: #f7fafc;
                            padding: 15px 20px;
                            border-radius: 8px;
                            margin: 25px 0;
                            text-align: center;
                            border: 1px solid #e2e8f0;
                        }
                        .last-session-label {
                            font-size: 12px;
                            color: #718096;
                            text-transform: uppercase;
                            letter-spacing: 1px;
                            margin-bottom: 5px;
                            font-weight: 600;
                        }
                        .last-session-date {
                            font-size: 16px;
                            color: #2d3748;
                            font-weight: 600;
                        }
                        .features {
                            margin: 35px 0;
                        }
                        .features-title {
                            font-size: 20px;
                            font-weight: 600;
                            color: #1a202c;
                            margin-bottom: 20px;
                            text-align: center;
                        }
                        .feature-list {
                            list-style: none;
                            padding: 0;
                        }
                        .feature-item {
                            padding: 15px 20px;
                            margin: 10px 0;
                            background-color: #f7fafc;
                            border-radius: 8px;
                            border-left: 4px solid #667eea;
                            display: flex;
                            align-items: center;
                            transition: all 0.3s ease;
                        }
                        .feature-item::before {
                            content: '✓';
                            color: #667eea;
                            font-weight: bold;
                            font-size: 20px;
                            margin-right: 15px;
                            background-color: #ede9fe;
                            width: 32px;
                            height: 32px;
                            border-radius: 50%;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            flex-shrink: 0;
                        }
                        .cta-section {
                            text-align: center;
                            margin: 40px 0 30px;
                        }
                        .button {
                            display: inline-block;
                            padding: 16px 40px;
                            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                            color: white !important;
                            text-decoration: none;
                            border-radius: 50px;
                            font-weight: 600;
                            font-size: 16px;
                            box-shadow: 0 4px 15px rgba(102, 126, 234, 0.4);
                            transition: all 0.3s ease;
                            letter-spacing: 0.5px;
                        }
                        .button:hover {
                            transform: translateY(-2px);
                            box-shadow: 0 6px 20px rgba(102, 126, 234, 0.5);
                        }
                        .support-text {
                            text-align: center;
                            color: #718096;
                            font-size: 14px;
                            margin: 30px 0 20px;
                            padding-top: 30px;
                            border-top: 1px solid #e2e8f0;
                        }
                        .signature {
                            margin-top: 25px;
                            color: #4a5568;
                        }
                        .signature strong {
                            color: #2d3748;
                            font-weight: 600;
                        }
                        .footer {
                            background-color: #f7fafc;
                            padding: 30px 40px;
                            text-align: center;
                            border-top: 1px solid #e2e8f0;
                        }
                        .footer-text {
                            color: #718096;
                            font-size: 12px;
                            line-height: 1.6;
                        }
                        .footer-link {
                            color: #667eea;
                            text-decoration: none;
                        }
                        @media only screen and (max-width: 600px) {
                            body {
                                padding: 10px;
                            }
                            .content {
                                padding: 30px 25px;
                            }
                            .header {
                                padding: 40px 25px;
                            }
                            .header h1 {
                                font-size: 26px;
                            }
                            .button {
                                padding: 14px 30px;
                                font-size: 15px;
                            }
                            .footer {
                                padding: 25px 25px;
                            }
                        }
                    </style>
                </head>
                <body>
                    <div class="email-container">
                        <div class="header">
                            <div class="header-content">
                                <span class="icon">👋</span>
                                <h1>We Miss You, ${user.name}!</h1>
                                <p>Your financial journey is waiting</p>
                            </div>
                        </div>
                        <div class="content">
                            <div class="greeting">Hello ${user.name},</div>
                            
                            <p style="color: #4a5568; margin-bottom: 20px;">
                                We hope this message finds you well! We've noticed that you haven't visited your ${COMPANY.name} recently, and we wanted to reach out.
                            </p>
                            
                            <div class="highlight-box">
                                <strong>${daysSinceLastSession} ${daysSinceLastSession !== 1 ? 'days' : 'day'}</strong>
                                <span class="days">since your last visit</span>
                            </div>
                            
                            <div class="last-session">
                                <div class="last-session-label">Last Session</div>
                                <div class="last-session-date">${new Date(lastSessionAt).toLocaleString()}</div>
                            </div>
                            
                            <p style="color: #4a5568; margin: 25px 0;">
                                Don't let your financial goals slip away! Your dashboard is ready and waiting for you. Here's what you can do when you return:
                            </p>
                            
                            <div class="features">
                                <div class="features-title">Stay on Top of Your Finances</div>
                                <ul class="feature-list">
                                    <li class="feature-item">View your complete financial overview at a glance</li>
                                    <li class="feature-item">Track all your recent transactions and spending patterns</li>
                                    <li class="feature-item">Monitor your budget progress and stay within limits</li>
                                    <li class="feature-item">Achieve your financial goals with personalized insights</li>
                                </ul>
                            </div>
                            
                            <div class="cta-section">
                                <a href="https://piems.dev.dartcodes.com" class="button">Log In Now →</a>
                            </div>
                            
                            <div class="support-text">
                                Need help? Our support team is here for you. Just reply to this email or visit our help center.
                            </div>
                            
                            <div class="signature">
                                Best regards,<br>
                                <strong>${COMPANY.name}</strong>
                            </div>
                        </div>
                        <div class="footer">
                            <p class="footer-text">
                                This is an automated reminder email. You can <a href="#" class="footer-link">manage your email preferences</a> in your account settings at any time.
                            </p>
                        </div>
                    </div>
                </body>
                </html>
            `,
            text: `
                We Miss You, ${user.name}!

                We hope this message finds you well! We've noticed that you haven't visited your ${COMPANY.name} recently, and we wanted to reach out.

                ${daysSinceLastSession} ${daysSinceLastSession !== 1 ? 'days' : 'day'} since your last visit
                Last Session: ${new Date(lastSessionAt).toLocaleString()}

                Don't let your financial goals slip away! Your dashboard is ready and waiting for you. Here's what you can do when you return:

                • View your complete financial overview at a glance
                • Track all your recent transactions and spending patterns
                • Monitor your budget progress and stay within limits
                • Achieve your financial goals with personalized insights

                Log in now to continue managing your expenses effectively.

                Need help? Our support team is here for you. Just reply to this email or visit our help center.

                Best regards,
                ${COMPANY.name}

                ---
                This is an automated reminder email. You can manage your email preferences in your account settings at any time.
            `,
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info(`Reminder email sent to ${user.email}: ${info.messageId}`);
        return true;
    } catch (error) {
        logger.error(`Failed to send reminder email to ${user.email}:`, error);
        return false;
    }
};

/**
 * Send OTP email for email verification
 * @param {Object} user - User object with name and email
 * @param {string} otp - OTP code to send
 * @returns {Promise<boolean>} - Success status
 */
const sendOTPEmail = async (user, otp) => {
    if (!transporter) {
        logger.warn('Email service not available. Cannot send OTP email.');
        return false;
    }

    try {
        const mailOptions = {
            from: `"${config.email.fromName}" <${config.email.from}>`,
            to: user.email,
            subject: `Verify Your Email Address - ${COMPANY.name}`,
            html: `
                <!DOCTYPE html>
                <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <meta http-equiv="X-UA-Compatible" content="IE=edge">
                    <style>
                        * {
                            margin: 0;
                            padding: 0;
                            box-sizing: border-box;
                        }
                        body {
                            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
                            line-height: 1.7;
                            color: #2d3748;
                            background-color: #f7fafc;
                            padding: 20px;
                            -webkit-font-smoothing: antialiased;
                            -moz-osx-font-smoothing: grayscale;
                        }
                        .email-container {
                            max-width: 600px;
                            margin: 0 auto;
                            background-color: #ffffff;
                            border-radius: 12px;
                            overflow: hidden;
                            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.07), 0 10px 20px rgba(0, 0, 0, 0.05);
                        }
                        .header {
                            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                            color: white;
                            padding: 50px 30px;
                            text-align: center;
                            position: relative;
                        }
                        .header h1 {
                            font-size: 32px;
                            font-weight: 700;
                            margin-bottom: 10px;
                            letter-spacing: -0.5px;
                        }
                        .header p {
                            font-size: 16px;
                            opacity: 0.95;
                            font-weight: 300;
                        }
                        .content {
                            padding: 50px 40px;
                            background-color: #ffffff;
                        }
                        .greeting {
                            font-size: 18px;
                            color: #4a5568;
                            margin-bottom: 25px;
                            font-weight: 500;
                        }
                        .otp-box {
                            background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
                            border: 2px solid #f59e0b;
                            padding: 30px;
                            border-radius: 12px;
                            margin: 30px 0;
                            text-align: center;
                        }
                        .otp-code {
                            font-size: 48px;
                            font-weight: 700;
                            color: #92400e;
                            letter-spacing: 8px;
                            font-family: 'Courier New', monospace;
                            margin: 20px 0;
                        }
                        .otp-label {
                            color: #78350f;
                            font-size: 14px;
                            text-transform: uppercase;
                            letter-spacing: 1px;
                            font-weight: 600;
                        }
                        .info-box {
                            background-color: #f7fafc;
                            padding: 20px;
                            border-radius: 8px;
                            margin: 25px 0;
                            border-left: 4px solid #667eea;
                        }
                        .info-box p {
                            color: #4a5568;
                            font-size: 14px;
                            margin: 5px 0;
                        }
                        .footer {
                            background-color: #f7fafc;
                            padding: 30px 40px;
                            text-align: center;
                            border-top: 1px solid #e2e8f0;
                        }
                        .footer-text {
                            color: #718096;
                            font-size: 12px;
                            line-height: 1.6;
                        }
                        @media only screen and (max-width: 600px) {
                            body {
                                padding: 10px;
                            }
                            .content {
                                padding: 30px 25px;
                            }
                            .header {
                                padding: 40px 25px;
                            }
                            .header h1 {
                                font-size: 26px;
                            }
                            .otp-code {
                                font-size: 36px;
                                letter-spacing: 4px;
                            }
                        }
                    </style>
                </head>
                <body>
                    <div class="email-container">
                        <div class="header">
                            <h1>Verify Your Email</h1>
                            <p>Complete your account registration</p>
                        </div>
                        <div class="content">
                            <div class="greeting">Hello ${user.name},</div>
                            
                            <p style="color: #4a5568; margin-bottom: 20px;">
                                Thank you for signing up! To complete your registration and start using the ${COMPANY.name}, please verify your email address using the OTP code below.
                            </p>
                            
                            <div class="otp-box">
                                <div class="otp-label">Your Verification Code</div>
                                <div class="otp-code">${otp}</div>
                            </div>
                            
                            <div class="info-box">
                                <p><strong>⏱️ This code will expire in 10 minutes</strong></p>
                                <p>If you didn't create an account, please ignore this email.</p>
                            </div>
                            
                            <p style="color: #4a5568; margin-top: 25px;">
                                Enter this code in the verification page to activate your account.
                            </p>
                        </div>
                        <div class="footer">
                            <p class="footer-text">
                                This is an automated email from ${COMPANY.name}. Please do not reply to this email.
                            </p>
                        </div>
                    </div>
                </body>
                </html>
            `,
            text: `
                Verify Your Email Address - ${COMPANY.name}

                Hello ${user.name},

                Thank you for signing up! To complete your registration and start using the ${COMPANY.name}, please verify your email address using the OTP code below.

                Your Verification Code: ${otp}

                This code will expire in 10 minutes.

                Enter this code in the verification page to activate your account.

                If you didn't create an account, please ignore this email.

                ---
                This is an automated email from ${COMPANY.name}. Please do not reply to this email.
            `,
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info(`OTP email sent to ${user.email}: ${info.messageId}`);
        return true;
    } catch (error) {
        logger.error(`Failed to send OTP email to ${user.email}:`, error);
        return false;
    }
};

/**
 * Send password reset OTP email
 * @param {Object} user - User object with name and email
 * @param {string} otp - OTP code to send
 * @returns {Promise<boolean>} - Success status
 */
const sendPasswordResetOTP = async (user, otp) => {
    if (!transporter) {
        logger.warn('Email service not available. Cannot send password reset OTP email.');
        return false;
    }

    try {
        const mailOptions = {
            from: `"${config.email.fromName}" <${config.email.from}>`,
            to: user.email,
            subject: `Reset Your Password - ${COMPANY.name}`,
            html: `
                <!DOCTYPE html>
                <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <meta http-equiv="X-UA-Compatible" content="IE=edge">
                    <style>
                        * {
                            margin: 0;
                            padding: 0;
                            box-sizing: border-box;
                        }
                        body {
                            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
                            line-height: 1.7;
                            color: #2d3748;
                            background-color: #f7fafc;
                            padding: 20px;
                            -webkit-font-smoothing: antialiased;
                            -moz-osx-font-smoothing: grayscale;
                        }
                        .email-container {
                            max-width: 600px;
                            margin: 0 auto;
                            background-color: #ffffff;
                            border-radius: 12px;
                            overflow: hidden;
                            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.07), 0 10px 20px rgba(0, 0, 0, 0.05);
                        }
                        .header {
                            background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
                            color: white;
                            padding: 50px 30px;
                            text-align: center;
                            position: relative;
                        }
                        .header h1 {
                            font-size: 32px;
                            font-weight: 700;
                            margin-bottom: 10px;
                            letter-spacing: -0.5px;
                        }
                        .header p {
                            font-size: 16px;
                            opacity: 0.95;
                            font-weight: 300;
                        }
                        .content {
                            padding: 50px 40px;
                            background-color: #ffffff;
                        }
                        .greeting {
                            font-size: 18px;
                            color: #4a5568;
                            margin-bottom: 25px;
                            font-weight: 500;
                        }
                        .otp-box {
                            background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
                            border: 2px solid #ef4444;
                            padding: 30px;
                            border-radius: 12px;
                            margin: 30px 0;
                            text-align: center;
                        }
                        .otp-code {
                            font-size: 48px;
                            font-weight: 700;
                            color: #991b1b;
                            letter-spacing: 8px;
                            font-family: 'Courier New', monospace;
                            margin: 20px 0;
                        }
                        .otp-label {
                            color: #7f1d1d;
                            font-size: 14px;
                            text-transform: uppercase;
                            letter-spacing: 1px;
                            font-weight: 600;
                        }
                        .info-box {
                            background-color: #fef2f2;
                            padding: 20px;
                            border-radius: 8px;
                            margin: 25px 0;
                            border-left: 4px solid #ef4444;
                        }
                        .info-box p {
                            color: #7f1d1d;
                            font-size: 14px;
                            margin: 5px 0;
                        }
                        .warning-box {
                            background-color: #fffbeb;
                            padding: 20px;
                            border-radius: 8px;
                            margin: 25px 0;
                            border-left: 4px solid #f59e0b;
                        }
                        .warning-box p {
                            color: #78350f;
                            font-size: 14px;
                            margin: 5px 0;
                        }
                        .footer {
                            background-color: #f7fafc;
                            padding: 30px 40px;
                            text-align: center;
                            border-top: 1px solid #e2e8f0;
                        }
                        .footer-text {
                            color: #718096;
                            font-size: 12px;
                            line-height: 1.6;
                        }
                        @media only screen and (max-width: 600px) {
                            body {
                                padding: 10px;
                            }
                            .content {
                                padding: 30px 25px;
                            }
                            .header {
                                padding: 40px 25px;
                            }
                            .header h1 {
                                font-size: 26px;
                            }
                            .otp-code {
                                font-size: 36px;
                                letter-spacing: 4px;
                            }
                        }
                    </style>
                </head>
                <body>
                    <div class="email-container">
                        <div class="header">
                            <h1>Reset Your Password</h1>
                            <p>Secure password reset request</p>
                        </div>
                        <div class="content">
                            <div class="greeting">Hello ${user.name},</div>
                            
                            <p style="color: #4a5568; margin-bottom: 20px;">
                                We received a request to reset your password for your ${COMPANY.name} account. Use the verification code below to proceed with resetting your password.
                            </p>
                            
                            <div class="otp-box">
                                <div class="otp-label">Your Password Reset Code</div>
                                <div class="otp-code">${otp}</div>
                            </div>
                            
                            <div class="info-box">
                                <p><strong>⏱️ This code will expire in 10 minutes</strong></p>
                                <p>For security reasons, please do not share this code with anyone.</p>
                            </div>
                            
                            <div class="warning-box">
                                <p><strong>⚠️ Security Notice</strong></p>
                                <p>If you didn't request a password reset, please ignore this email. Your account remains secure.</p>
                            </div>
                            
                            <p style="color: #4a5568; margin-top: 25px;">
                                Enter this code along with your new password on the password reset page.
                            </p>
                        </div>
                        <div class="footer">
                            <p class="footer-text">
                                This is an automated email from ${COMPANY.name}. Please do not reply to this email.
                            </p>
                        </div>
                    </div>
                </body>
                </html>
            `,
            text: `
                Reset Your Password - ${COMPANY.name}

                Hello ${user.name},

                We received a request to reset your password for your ${COMPANY.name} account. Use the verification code below to proceed with resetting your password.

                Your Password Reset Code: ${otp}

                This code will expire in 10 minutes.

                For security reasons, please do not share this code with anyone.

                If you didn't request a password reset, please ignore this email. Your account remains secure.

                Enter this code along with your new password on the password reset page.

                ---
                This is an automated email from ${COMPANY.name}. Please do not reply to this email.
            `,
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info(`Password reset OTP email sent to ${user.email}: ${info.messageId}`);
        return true;
    } catch (error) {
        logger.error(`Failed to send password reset OTP email to ${user.email}:`, error);
        return false;
    }
};

/**
 * Verify email service connection
 * @returns {Promise<boolean>} - Connection status
 */
const verifyEmailConnection = async () => {
    if (!transporter) {
        return false;
    }

    try {
        await transporter.verify();
        logger.info('Email service connection verified');
        return true;
    } catch (error) {
        logger.error('Email service connection verification failed:', error);
        return false;
    }
};

/**
 * Send welcome email to a newly registered Referral Agent
 * @param {Object} user - User object with name and email
 * @param {string} password - Generated password
 * @param {string} portalUrl - URL to the Ref portal
 * @returns {Promise<boolean>} - Success status
 */
const sendRefWelcomeEmail = async (user, password, otp, portalUrl = 'https://piliyandala-salesforce.server.dartcodes.com') => {
    if (!transporter) {
        logger.warn('Email service not available. Cannot send Ref welcome email.');
        return false;
    }

    const verifyLink = `${portalUrl}/verify-email?email=${encodeURIComponent(user.email)}&otp=${otp}`;

    try {
        const mailOptions = {
            from: `"${config.email.fromName}" <${config.email.from}>`,
            to: user.email,
            subject: 'Welcome to Ref Portal - Verify Your Account',
            html: `
                <!DOCTYPE html>
                <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <style>
                        body { font-family: -apple-system, sans-serif; line-height: 1.6; color: #2d3748; background-color: #f7fafc; padding: 20px; }
                        .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
                        .header { background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); color: white; padding: 40px 20px; text-align: center; }
                        .content { padding: 40px; }
                        .credentials { background: #f8fafc; border: 1px solid #e2e8f0; padding: 20px; border-radius: 8px; margin: 20px 0; }
                        .button { display: inline-block; padding: 14px 30px; background: #3b82f6; color: white !important; text-decoration: none; border-radius: 8px; font-weight: 600; }
                        .footer { padding: 20px; text-align: center; font-size: 12px; color: #718096; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>Welcome, ${user.name}!</h1>
                            <p>Verify your account to get started</p>
                        </div>
                        <div class="content">
                            <p>Hello ${user.name},</p>
                            <p>Your account has been created. To activate your access and log in to the Ref Portal, please verify your email address by clicking the button below.</p>
                            
                            <div style="text-align: center; margin: 30px 0;">
                                <a href="${verifyLink}" class="button">Verify Email Address</a>
                            </div>

                            <p>Once verified, you can log in using these credentials:</p>
                            <div class="credentials">
                                <p><strong>Login URL:</strong> <a href="${portalUrl}/login">${portalUrl}/login</a></p>
                                <p><strong>Email:</strong> ${user.email}</p>
                                <p><strong>Password:</strong> ${password}</p>
                            </div>
                            
                            <p>For security, please change your password after logging in for the first time.</p>
                        </div>
                        <div class="footer">
                            <p>&copy; 2026 SWARNA CEMENT DISTRIBUTORS. All rights reserved.</p>
                        </div>
                    </div>
                </body>
                </html>
            `,
            text: `
                Welcome, ${user.name}!
                
                Please verify your account by clicking this link:
                ${verifyLink}
                
                Login Credentials (After Verification):
                URL: ${portalUrl}/login
                Email: ${user.email}
                Password: ${password}
            `,
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info(`Ref welcome email sent to ${user.email}: ${info.messageId}`);
        return true;
    } catch (error) {
        logger.error(`Failed to send Ref welcome email to ${user.email}:`, error);
        return false;
    }
};

module.exports = {
    initializeEmailService,
    sendInactiveSessionReminder,
    sendOTPEmail,
    sendPasswordResetOTP,
    sendRefWelcomeEmail,
    verifyEmailConnection,
};

