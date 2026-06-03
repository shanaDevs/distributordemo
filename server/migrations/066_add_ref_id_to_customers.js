'use strict';

module.exports = {
    async up(queryInterface, Sequelize) {
        try {
            await queryInterface.addColumn('customers', 'ref_id', {
                type: Sequelize.INTEGER,
                allowNull: true,
                references: {
                    model: 'refs',
                    key: 'id',
                },
                onUpdate: 'CASCADE',
                onDelete: 'SET NULL',
            });
        } catch (e) {
            if (e.original?.code !== 'ER_DUP_FIELDNAME' && e.code !== 'ER_DUP_FIELDNAME') throw e;
            // Column already exists — skip
        }
    },

    async down(queryInterface) {
        await queryInterface.removeColumn('customers', 'ref_id');
    },
};
