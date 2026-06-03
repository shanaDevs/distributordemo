/**
 * Quick migration script for loading_code column.
 * Run: node scripts/migrate_loading_code.js
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

async function run() {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        connectTimeout: 30000,
    });

    console.log('Connected to database');

    try {
        // Check if column exists
        const [cols] = await conn.query(`
            SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'sales_orders' AND COLUMN_NAME = 'loading_code'
        `, [process.env.DB_NAME]);

        if (cols.length === 0) {
            await conn.query(`
                ALTER TABLE sales_orders
                ADD COLUMN loading_code VARCHAR(50) NULL DEFAULT NULL
                COMMENT 'Auto-generated loading batch code (e.g. LD0001)'
            `);
            console.log('✓ Added loading_code column to sales_orders');
        } else {
            console.log('✓ loading_code column already exists');
        }

        // Insert sequence if not exists
        await conn.query(`INSERT IGNORE INTO sequences (name, current_value) VALUES ('loading_batch', 0)`);
        console.log('✓ loading_batch sequence ensured');

        console.log('\nMigration complete!');
    } finally {
        await conn.end();
    }
}

run().catch(e => {
    console.error('Migration failed:', e.message);
    process.exit(1);
});
