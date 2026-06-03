const { sequelize } = require('../config/database');

async function ensureSequencesTable() {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS sequences (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(50) NOT NULL UNIQUE,
            current_value INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
}

async function getNextSequence(name, prefix = '', padLength = 5) {
    await ensureSequencesTable();
    await sequelize.query(
        'INSERT INTO sequences (name, current_value) VALUES (?, 0) ON DUPLICATE KEY UPDATE name = name',
        { replacements: [name] }
    );
    await sequelize.query('UPDATE sequences SET current_value = current_value + 1 WHERE name = ?', {
        replacements: [name],
    });
    const [[row]] = await sequelize.query('SELECT current_value FROM sequences WHERE name = ?', {
        replacements: [name],
    });
    const value = (row && row.current_value) || 1;
    return prefix + String(value).padStart(padLength, '0');
}

module.exports = { getNextSequence };
