const { sequelize } = require('../config/database');

async function updateEnum() {
    try {
        console.log('🔄 Updating UserRole ENUM in database...');
        // This SQL command updates the ENUM column to include 'ref'
        await sequelize.query("ALTER TABLE user_roles MODIFY COLUMN role ENUM('super_admin', 'admin', 'user', 'ref') DEFAULT 'user'");
        console.log('✅ UserRole ENUM updated successfully');
    } catch (error) {
        console.error('❌ Error updating ENUM:', error.message);
    }
}

if (require.main === module) {
    updateEnum().then(() => process.exit(0));
}

module.exports = updateEnum;
