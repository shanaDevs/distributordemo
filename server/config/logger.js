/**
 * Simple logger that mirrors common log levels (info, warn, error).
 * Can be replaced later with winston/pino if needed.
 */
const logger = {
    info(...args) {
        console.log('[INFO]', ...args);
    },
    warn(...args) {
        console.warn('[WARN]', ...args);
    },
    error(...args) {
        console.error('[ERROR]', ...args);
    },
    debug(...args) {
        if (process.env.NODE_ENV === 'development') {
            console.debug('[DEBUG]', ...args);
        }
    },
};

module.exports = logger;
