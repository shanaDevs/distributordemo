const https = require('https');
const logger = require('../config/logger');

/**
 * Send SMS to a mobile number
 * @param {string} mobile - Mobile number with country code (e.g., 94771234567)
 * @param {string} message - Message content
 * @returns {Promise<boolean>} - Success status
 */
const sendSMS = async (mobile, message) => {
    return new Promise((resolve, reject) => {
        try {
            // Basic normalization for Sri Lankan numbers
            let formattedMobile = mobile.replace(/\D/g, '');
            if (formattedMobile.startsWith('0')) {
                formattedMobile = '94' + formattedMobile.substring(1);
            } else if (!formattedMobile.startsWith('94')) {
                formattedMobile = '94' + formattedMobile;
            }

            logger.info(`Attempting to send SMS to ${formattedMobile}: ${message}`);

            // For now, we simulate the send. 
            // To use a real provider (like Notify.lk), you would use https.get() here.
            
            /* Example for Notify.lk using built-in https:
            const userId = process.env.SMS_USER_ID;
            const apiKey = process.env.SMS_API_KEY;
            const senderId = process.env.SMS_SENDER_ID || 'NotifyDemo';
            const encodedMessage = encodeURIComponent(message);
            
            const url = `https://app.notify.lk/api/v1/send?user_id=${userId}&api_key=${apiKey}&sender_id=${senderId}&to=${formattedMobile}&message=${encodedMessage}`;
            
            https.get(url, (res) => {
                let data = '';
                res.on('data', (chunk) => { data += chunk; });
                res.on('end', () => {
                    const response = JSON.parse(data);
                    if (response.status === 'success') {
                        logger.info(`SMS sent successfully to ${formattedMobile}`);
                        resolve(true);
                    } else {
                        logger.error(`SMS provider error: ${data}`);
                        resolve(false);
                    }
                });
            }).on('error', (err) => {
                logger.error(`HTTPS request error: ${err.message}`);
                resolve(false);
            });
            */

            console.log('--- SMS SIMULATION ---');
            console.log(`TO: ${formattedMobile}`);
            console.log(`MESSAGE: ${message}`);
            console.log('----------------------');

            resolve(true);
        } catch (error) {
            logger.error(`Failed to send SMS to ${mobile}:`, error);
            resolve(false);
        }
    });
};

/**
 * Send welcome SMS to a newly registered Referral Agent
 * @param {Object} user - User object with name and mobile
 * @param {string} password - Generated password
 */
const sendRefWelcomeSMS = async (user, password) => {
    const portalUrl = 'https://piliyandala-salesforce.server.dartcodes.com/login'; // Should be from config
    const message = `Welcome to Ref Portal! Hello ${user.name}, your account is ready. Login: ${user.email} PW: ${password} at ${portalUrl}`;
    
    return sendSMS(user.mobile, message);
};

module.exports = {
    sendSMS,
    sendRefWelcomeSMS
};
