const { Role } = require('../models');

async function seedRoles() {
    try {
        const roles = [
            { name: 'super admin', description: 'Full system access' },
            { name: 'admin', description: 'Administrative access' },
            { name: 'ref', description: 'Referral Agent access' }
        ];

        for (const roleData of roles) {
            const [role, created] = await Role.findOrCreate({
                where: { name: roleData.name },
                defaults: roleData
            });
            if (created) {
                console.log(`✅ Role created: ${roleData.name}`);
            } else {
                console.log(`ℹ️ Role already exists: ${roleData.name}`);
            }
        }
        console.log('🏁 Roles seeding completed');
    } catch (error) {
        console.error('❌ Error seeding roles:', error);
    }
}

// If running directly
if (require.main === module) {
    const { sequelize } = require('../config/database');
    sequelize.authenticate()
        .then(() => seedRoles())
        .then(() => process.exit(0))
        .catch(err => {
            console.error(err);
            process.exit(1);
        });
}

module.exports = seedRoles;
