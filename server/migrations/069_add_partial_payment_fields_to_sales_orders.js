const { DataTypes } = require('sequelize');

module.exports = {
  async up(sequelize, Sequelize) {
    const transaction = await sequelize.transaction();
    try {
      try {
        await sequelize.queryInterface.addColumn(
          'sales_orders',
          'paid_amount',
          {
            type: DataTypes.DECIMAL(15, 4),
            allowNull: true,
            defaultValue: null,
            comment: 'Amount paid immediately (for partial/mixed payments)'
          },
          { transaction }
        );
      } catch (e) {
        if (e.original?.code !== 'ER_DUP_FIELDNAME' && e.code !== 'ER_DUP_FIELDNAME') throw e;
      }

      try {
        await sequelize.queryInterface.addColumn(
          'sales_orders',
          'credit_amount',
          {
            type: DataTypes.DECIMAL(15, 4),
            allowNull: true,
            defaultValue: null,
            comment: 'Amount remaining as credit (for partial/mixed payments)'
          },
          { transaction }
        );
      } catch (e) {
        if (e.original?.code !== 'ER_DUP_FIELDNAME' && e.code !== 'ER_DUP_FIELDNAME') throw e;
      }

      await transaction.commit();
    } catch (e) {
      await transaction.rollback();
      throw e;
    }
  },

  async down(sequelize, Sequelize) {
    const transaction = await sequelize.transaction();
    try {
      await sequelize.queryInterface.removeColumn('sales_orders', 'paid_amount', { transaction });
      await sequelize.queryInterface.removeColumn('sales_orders', 'credit_amount', { transaction });
      await transaction.commit();
    } catch (e) {
      await transaction.rollback();
      throw e;
    }
  }
};
