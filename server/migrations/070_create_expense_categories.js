const { DataTypes } = require('sequelize');

module.exports = {
  async up(sequelize, Sequelize) {
    const transaction = await sequelize.transaction();
    try {
      // Create expense_categories table with hierarchical support
      await sequelize.queryInterface.createTable(
        'expense_categories',
        {
          id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
          },
          parent_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
              model: 'expense_categories',
              key: 'id'
            },
            onDelete: 'SET NULL',
            comment: 'Parent category for hierarchical structure'
          },
          name: {
            type: DataTypes.STRING(100),
            allowNull: false,
            comment: 'Expense category name'
          },
          description: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'Category description'
          },
          created_at: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
            allowNull: false
          },
          updated_at: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
            allowNull: false
          },
          deleted_at: {
            type: DataTypes.DATE,
            allowNull: true,
            comment: 'Soft delete timestamp'
          }
        },
        { transaction }
      );

      // Create index on parent_id for hierarchical queries
      await sequelize.queryInterface.addIndex(
        'expense_categories',
        ['parent_id'],
        { transaction, name: 'idx_expense_categories_parent_id' }
      );

      // Create index on name for searching
      await sequelize.queryInterface.addIndex(
        'expense_categories',
        ['name'],
        { transaction, name: 'idx_expense_categories_name' }
      );

      await transaction.commit();
    } catch (e) {
      await transaction.rollback();
      throw e;
    }
  },

  async down(sequelize, Sequelize) {
    const transaction = await sequelize.transaction();
    try {
      await sequelize.queryInterface.dropTable('expense_categories', { transaction });
      await transaction.commit();
    } catch (e) {
      await transaction.rollback();
      throw e;
    }
  }
};
