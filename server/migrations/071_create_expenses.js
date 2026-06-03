const { DataTypes } = require('sequelize');

module.exports = {
  async up(sequelize, Sequelize) {
    const transaction = await sequelize.transaction();
    try {
      // Create expenses table
      await sequelize.queryInterface.createTable(
        'expenses',
        {
          id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
          },
          expense_category_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
              model: 'expense_categories',
              key: 'id'
            },
            onDelete: 'RESTRICT',
            comment: 'Reference to expense category'
          },
          amount: {
            type: DataTypes.DECIMAL(15, 2),
            allowNull: false,
            defaultValue: 0.00,
            comment: 'Expense amount in base currency'
          },
          expense_date: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
            comment: 'Date when expense occurred'
          },
          notes: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'Additional notes/description for expense'
          },
          payment_method: {
            type: DataTypes.STRING(50),
            allowNull: true,
            defaultValue: 'Cash',
            comment: 'Payment method (Cash, Bank Transfer, Cheque, Card)'
          },
          reference_number: {
            type: DataTypes.STRING(100),
            allowNull: true,
            comment: 'Reference number (Bill #, Transaction ID, etc.)'
          },
          created_by: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
              model: 'users',
              key: 'id'
            },
            onDelete: 'SET NULL',
            comment: 'User who recorded the expense'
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

      // Create indexes for common queries
      await sequelize.queryInterface.addIndex(
        'expenses',
        ['expense_category_id'],
        { transaction, name: 'idx_expenses_category_id' }
      );

      await sequelize.queryInterface.addIndex(
        'expenses',
        ['expense_date'],
        { transaction, name: 'idx_expenses_date' }
      );

      await sequelize.queryInterface.addIndex(
        'expenses',
        ['created_by'],
        { transaction, name: 'idx_expenses_created_by' }
      );

      // Index for date range queries (for monthly/annual reports)
      await sequelize.queryInterface.addIndex(
        'expenses',
        ['expense_date', 'expense_category_id'],
        { transaction, name: 'idx_expenses_date_category' }
      );

      // Index for soft delete queries
      await sequelize.queryInterface.addIndex(
        'expenses',
        ['deleted_at'],
        { transaction, name: 'idx_expenses_deleted_at' }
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
      await sequelize.queryInterface.dropTable('expenses', { transaction });
      await transaction.commit();
    } catch (e) {
      await transaction.rollback();
      throw e;
    }
  }
};
