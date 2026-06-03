const { sequelize } = require('../config/database');
const seedRolesAndPermissions = require('./01_roles_and_permissions');

const runSeeds = async () => {
    try {
        console.log('Running seeds...\n');
        await sequelize.authenticate();
        console.log('Database connection established\n');

        await seedRolesAndPermissions();

        console.log('\nAll seeds completed successfully');
        process.exit(0);
    } catch (error) {
        console.error('Seed error:', error);
        process.exit(1);
    }
};

runSeeds();
