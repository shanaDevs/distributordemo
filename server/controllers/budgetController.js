const { Budget, BudgetCategory, Category, Transaction, RecurringExpense, SavingsGoal } = require('../models');
const { Op } = require('sequelize');
const { validationResult } = require('express-validator');
const { Sequelize } = require('sequelize');

// Helper function to calculate period dates
const getPeriodDates = (periodType, year, month, week) => {
    let periodStart, periodEnd;

    if (periodType === 'monthly') {
        periodStart = new Date(year, month - 1, 1);
        periodEnd = new Date(year, month, 0); // Last day of month
    } else { // weekly
        const date = new Date(year, 0, 1 + (week - 1) * 7);
        const dayOfWeek = date.getDay();
        periodStart = new Date(date);
        periodStart.setDate(date.getDate() - dayOfWeek); // Start of week (Sunday)
        periodEnd = new Date(periodStart);
        periodEnd.setDate(periodStart.getDate() + 6); // End of week (Saturday)
    }

    return {
        periodStart: periodStart.toISOString().split('T')[0],
        periodEnd: periodEnd.toISOString().split('T')[0]
    };
};

// Helper function to calculate spent amounts for budget categories
const calculateSpentAmounts = async (budgetId, periodStart, periodEnd) => {
    const budget = await Budget.findByPk(budgetId, {
        include: [{ model: BudgetCategory, as: 'budgetCategories', include: [{ model: Category, as: 'category' }] }]
    });

    if (!budget) return;

    for (const budgetCategory of budget.budgetCategories) {
        const spent = await Transaction.sum('amount', {
            where: {
                userId: budget.userId,
                categoryId: budgetCategory.categoryId,
                type: 'expense',
                date: {
                    [Op.between]: [periodStart, periodEnd]
                }
            }
        });

        const spentAmount = parseFloat(spent || 0);
        const allocatedAmount = parseFloat(budgetCategory.allocatedAmount);
        const remainingAmount = allocatedAmount - spentAmount;

        await budgetCategory.update({
            spentAmount,
            remainingAmount
        });
    }
};

// Create or update budget
const createOrUpdateBudget = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
        }

        const { periodType, year, month, week, income, savingsGoal, categories, carryForward } = req.body;

        // Calculate period dates
        const { periodStart, periodEnd } = getPeriodDates(periodType, year, month, week);

        // Check if budget already exists for this period
        let budget = await Budget.findOne({
            where: {
                userId: req.userId,
                periodType,
                periodStart,
                periodEnd
            }
        });

        // Calculate total budgeted
        const totalBudgeted = categories.reduce((sum, cat) => sum + parseFloat(cat.allocatedAmount || 0), 0);

        // Get previous period balance if carryForward is true
        let previousBalance = 0;
        if (carryForward && !budget) {
            const previousPeriod = periodType === 'monthly'
                ? new Date(year, month - 2, 1)
                : new Date(year, 0, 1 + (week - 2) * 7);

            const prevBudget = await Budget.findOne({
                where: {
                    userId: req.userId,
                    periodType,
                    periodStart: { [Op.lte]: previousPeriod.toISOString().split('T')[0] }
                },
                order: [['periodStart', 'DESC']]
            });

            if (prevBudget) {
                const prevCategories = await BudgetCategory.findAll({ where: { budgetId: prevBudget.id } });
                previousBalance = prevCategories.reduce((sum, cat) =>
                    sum + parseFloat(cat.remainingAmount || 0), 0);
            }
        }

        if (budget) {
            // Update existing budget
            await budget.update({
                income: parseFloat(income),
                savingsGoal: parseFloat(savingsGoal),
                totalBudgeted,
                carryForward: carryForward || false,
                previousBalance
            });

            // Update or create budget categories
            for (const cat of categories) {
                await BudgetCategory.upsert({
                    budgetId: budget.id,
                    categoryId: cat.categoryId,
                    allocatedAmount: parseFloat(cat.allocatedAmount)
                });
            }

            // Remove categories not in the new list
            await BudgetCategory.destroy({
                where: {
                    budgetId: budget.id,
                    categoryId: { [Op.notIn]: categories.map(c => c.categoryId) }
                }
            });
        } else {
            // Deactivate other budgets for this period type
            await Budget.update(
                { isActive: false },
                {
                    where: {
                        userId: req.userId,
                        periodType,
                        isActive: true
                    }
                }
            );

            // Create new budget
            budget = await Budget.create({
                userId: req.userId,
                periodType,
                periodStart,
                periodEnd,
                income: parseFloat(income),
                savingsGoal: parseFloat(savingsGoal),
                totalBudgeted,
                carryForward: carryForward || false,
                previousBalance,
                isActive: true
            });

            // Create budget categories
            const budgetCategories = categories.map(cat => ({
                budgetId: budget.id,
                categoryId: cat.categoryId,
                allocatedAmount: parseFloat(cat.allocatedAmount),
                spentAmount: 0,
                remainingAmount: parseFloat(cat.allocatedAmount)
            }));

            await BudgetCategory.bulkCreate(budgetCategories);
        }

        // Calculate spent amounts
        await calculateSpentAmounts(budget.id, periodStart, periodEnd);

        // Fetch complete budget with categories
        const completeBudget = await Budget.findByPk(budget.id, {
            include: [
                {
                    model: BudgetCategory,
                    as: 'budgetCategories',
                    include: [{ model: Category, as: 'category' }]
                }
            ]
        });

        res.status(201).json({
            success: true,
            message: budget.id ? 'Budget updated successfully' : 'Budget created successfully',
            data: { budget: completeBudget }
        });
    } catch (error) {
        console.error('Create/Update budget error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating/updating budget',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Get current active budget
const getCurrentBudget = async (req, res) => {
    try {
        const { periodType = 'monthly', year, month, week } = req.query;

        let periodStart, periodEnd;
        if (year && (month || week)) {
            const dates = getPeriodDates(periodType, parseInt(year), parseInt(month || 1), parseInt(week || 1));
            periodStart = dates.periodStart;
            periodEnd = dates.periodEnd;
        } else {
            // Default to current period
            const now = new Date();
            if (periodType === 'monthly') {
                periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
                periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
            } else {
                const weekStart = new Date(now);
                weekStart.setDate(now.getDate() - now.getDay());
                periodStart = weekStart.toISOString().split('T')[0];
                const weekEnd = new Date(weekStart);
                weekEnd.setDate(weekStart.getDate() + 6);
                periodEnd = weekEnd.toISOString().split('T')[0];
            }
        }

        let budget = await Budget.findOne({
            where: {
                userId: req.userId,
                periodType,
                periodStart,
                periodEnd
            },
            include: [
                {
                    model: BudgetCategory,
                    as: 'budgetCategories',
                    include: [{ model: Category, as: 'category' }]
                }
            ],
            order: [[{ model: BudgetCategory, as: 'budgetCategories' }, 'id', 'ASC']]
        });

        // If no budget found, return null
        if (!budget) {
            return res.json({
                success: true,
                data: { budget: null }
            });
        }

        // Recalculate spent amounts
        await calculateSpentAmounts(budget.id, periodStart, periodEnd);

        // Refresh budget data
        budget = await Budget.findByPk(budget.id, {
            include: [
                {
                    model: BudgetCategory,
                    as: 'budgetCategories',
                    include: [{ model: Category, as: 'category' }]
                }
            ]
        });

        res.json({
            success: true,
            data: { budget }
        });
    } catch (error) {
        console.error('Get current budget error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching budget',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Get budget tracking (budget vs actual)
const getBudgetTracking = async (req, res) => {
    try {
        const { budgetId } = req.params;

        const budget = await Budget.findByPk(budgetId, {
            where: { userId: req.userId },
            include: [
                {
                    model: BudgetCategory,
                    as: 'budgetCategories',
                    include: [{ model: Category, as: 'category' }]
                }
            ]
        });

        if (!budget) {
            return res.status(404).json({
                success: false,
                message: 'Budget not found'
            });
        }

        // Recalculate spent amounts
        await calculateSpentAmounts(budget.id, budget.periodStart, budget.periodEnd);

        // Refresh budget
        const updatedBudget = await Budget.findByPk(budgetId, {
            include: [
                {
                    model: BudgetCategory,
                    as: 'budgetCategories',
                    include: [{ model: Category, as: 'category' }]
                }
            ]
        });

        // Calculate totals
        const totalAllocated = updatedBudget.budgetCategories.reduce(
            (sum, cat) => sum + parseFloat(cat.allocatedAmount), 0
        );
        const totalSpent = updatedBudget.budgetCategories.reduce(
            (sum, cat) => sum + parseFloat(cat.spentAmount), 0
        );
        const totalRemaining = totalAllocated - totalSpent;

        // Get actual income for the period
        const actualIncome = await Transaction.sum('amount', {
            where: {
                userId: req.userId,
                type: 'income',
                date: {
                    [Op.between]: [budget.periodStart, budget.periodEnd]
                }
            }
        }) || 0;

        // Check for overspending alerts
        const overspendingAlerts = updatedBudget.budgetCategories
            .filter(cat => parseFloat(cat.spentAmount) > parseFloat(cat.allocatedAmount))
            .map(cat => ({
                categoryId: cat.categoryId,
                categoryName: cat.category.name,
                allocated: parseFloat(cat.allocatedAmount),
                spent: parseFloat(cat.spentAmount),
                overAmount: parseFloat(cat.spentAmount) - parseFloat(cat.allocatedAmount)
            }));

        res.json({
            success: true,
            data: {
                budget: updatedBudget,
                summary: {
                    totalAllocated,
                    totalSpent,
                    totalRemaining,
                    actualIncome: parseFloat(actualIncome),
                    plannedIncome: parseFloat(budget.income),
                    savingsGoal: parseFloat(budget.savingsGoal)
                },
                overspendingAlerts
            }
        });
    } catch (error) {
        console.error('Get budget tracking error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching budget tracking',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Get all budgets
const getAllBudgets = async (req, res) => {
    try {
        const { periodType, page = 1, limit = 10 } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const where = { userId: req.userId };
        if (periodType) {
            where.periodType = periodType;
        }

        const { count, rows } = await Budget.findAndCountAll({
            where,
            include: [
                {
                    model: BudgetCategory,
                    as: 'budgetCategories',
                    include: [{ model: Category, as: 'category' }]
                }
            ],
            order: [['periodStart', 'DESC']],
            limit: parseInt(limit),
            offset
        });

        res.json({
            success: true,
            data: {
                budgets: rows,
                pagination: {
                    total: count,
                    page: parseInt(page),
                    limit: parseInt(limit),
                    totalPages: Math.ceil(count / parseInt(limit))
                }
            }
        });
    } catch (error) {
        console.error('Get all budgets error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching budgets',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Delete budget
const deleteBudget = async (req, res) => {
    try {
        const { budgetId } = req.params;

        const budget = await Budget.findOne({
            where: { id: budgetId, userId: req.userId }
        });

        if (!budget) {
            return res.status(404).json({
                success: false,
                message: 'Budget not found'
            });
        }

        await budget.destroy();

        res.json({
            success: true,
            message: 'Budget deleted successfully'
        });
    } catch (error) {
        console.error('Delete budget error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting budget',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Recurring Expenses CRUD
const createRecurringExpense = async (req, res) => {
    try {
        const { categoryId, name, amount, frequency, dayOfMonth, dayOfWeek, nextDueDate, autoDeduct, remark } = req.body;

        const recurringExpense = await RecurringExpense.create({
            userId: req.userId,
            categoryId,
            name,
            amount: parseFloat(amount),
            frequency,
            dayOfMonth: dayOfMonth ? parseInt(dayOfMonth) : null,
            dayOfWeek: dayOfWeek !== undefined ? parseInt(dayOfWeek) : null,
            nextDueDate,
            autoDeduct: autoDeduct || false,
            remark: remark || null
        });

        const complete = await RecurringExpense.findByPk(recurringExpense.id, {
            include: [{ model: Category, as: 'category' }]
        });

        res.status(201).json({
            success: true,
            message: 'Recurring expense created successfully',
            data: { recurringExpense: complete }
        });
    } catch (error) {
        console.error('Create recurring expense error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating recurring expense',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const getRecurringExpenses = async (req, res) => {
    try {
        const { isActive } = req.query;

        const where = { userId: req.userId };
        if (isActive !== undefined) {
            where.isActive = isActive === 'true';
        }

        const recurringExpenses = await RecurringExpense.findAll({
            where,
            include: [{ model: Category, as: 'category' }],
            order: [['nextDueDate', 'ASC']]
        });

        res.json({
            success: true,
            data: { recurringExpenses }
        });
    } catch (error) {
        console.error('Get recurring expenses error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching recurring expenses',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const updateRecurringExpense = async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body;

        const recurringExpense = await RecurringExpense.findOne({
            where: { id, userId: req.userId }
        });

        if (!recurringExpense) {
            return res.status(404).json({
                success: false,
                message: 'Recurring expense not found'
            });
        }

        if (updates.amount) updates.amount = parseFloat(updates.amount);
        if (updates.dayOfMonth) updates.dayOfMonth = parseInt(updates.dayOfMonth);
        if (updates.dayOfWeek !== undefined) updates.dayOfWeek = parseInt(updates.dayOfWeek);

        await recurringExpense.update(updates);

        const updated = await RecurringExpense.findByPk(id, {
            include: [{ model: Category, as: 'category' }]
        });

        res.json({
            success: true,
            message: 'Recurring expense updated successfully',
            data: { recurringExpense: updated }
        });
    } catch (error) {
        console.error('Update recurring expense error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating recurring expense',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const deleteRecurringExpense = async (req, res) => {
    try {
        const { id } = req.params;

        const recurringExpense = await RecurringExpense.findOne({
            where: { id, userId: req.userId }
        });

        if (!recurringExpense) {
            return res.status(404).json({
                success: false,
                message: 'Recurring expense not found'
            });
        }

        await recurringExpense.destroy();

        res.json({
            success: true,
            message: 'Recurring expense deleted successfully'
        });
    } catch (error) {
        console.error('Delete recurring expense error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting recurring expense',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Savings Goals CRUD
const createSavingsGoal = async (req, res) => {
    try {
        const { name, targetAmount, targetDate, monthlyContribution, description } = req.body;

        const savingsGoal = await SavingsGoal.create({
            userId: req.userId,
            name,
            targetAmount: parseFloat(targetAmount),
            targetDate: targetDate || null,
            monthlyContribution: monthlyContribution ? parseFloat(monthlyContribution) : null,
            description: description || null,
            currentAmount: 0
        });

        res.status(201).json({
            success: true,
            message: 'Savings goal created successfully',
            data: { savingsGoal }
        });
    } catch (error) {
        console.error('Create savings goal error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating savings goal',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const getSavingsGoals = async (req, res) => {
    try {
        const { isActive } = req.query;

        const where = { userId: req.userId };
        if (isActive !== undefined) {
            where.isActive = isActive === 'true';
        }

        const savingsGoals = await SavingsGoal.findAll({
            where,
            order: [['targetDate', 'ASC']]
        });

        // Calculate progress and estimated completion
        const goalsWithProgress = savingsGoals.map(goal => {
            const progress = (parseFloat(goal.currentAmount) / parseFloat(goal.targetAmount)) * 100;
            let estimatedMonths = null;

            if (goal.monthlyContribution && parseFloat(goal.monthlyContribution) > 0) {
                const remaining = parseFloat(goal.targetAmount) - parseFloat(goal.currentAmount);
                estimatedMonths = Math.ceil(remaining / parseFloat(goal.monthlyContribution));
            }

            return {
                ...goal.toJSON(),
                progress: Math.min(100, Math.max(0, progress)),
                estimatedMonths
            };
        });

        res.json({
            success: true,
            data: { savingsGoals: goalsWithProgress }
        });
    } catch (error) {
        console.error('Get savings goals error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching savings goals',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const updateSavingsGoal = async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body;

        const savingsGoal = await SavingsGoal.findOne({
            where: { id, userId: req.userId }
        });

        if (!savingsGoal) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        if (updates.targetAmount) updates.targetAmount = parseFloat(updates.targetAmount);
        if (updates.currentAmount !== undefined) updates.currentAmount = parseFloat(updates.currentAmount);
        if (updates.monthlyContribution) updates.monthlyContribution = parseFloat(updates.monthlyContribution);

        await savingsGoal.update(updates);

        res.json({
            success: true,
            message: 'Savings goal updated successfully',
            data: { savingsGoal }
        });
    } catch (error) {
        console.error('Update savings goal error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating savings goal',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

const deleteSavingsGoal = async (req, res) => {
    try {
        const { id } = req.params;

        const savingsGoal = await SavingsGoal.findOne({
            where: { id, userId: req.userId }
        });

        if (!savingsGoal) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        await savingsGoal.destroy();

        res.json({
            success: true,
            message: 'Savings goal deleted successfully'
        });
    } catch (error) {
        console.error('Delete savings goal error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting savings goal',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Reset budget (create new period)
const resetBudget = async (req, res) => {
    try {
        const { periodType, carryForward } = req.body;

        const now = new Date();
        let periodStart, periodEnd;

        if (periodType === 'monthly') {
            periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
            periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
        } else {
            const weekStart = new Date(now);
            weekStart.setDate(now.getDate() - now.getDay());
            periodStart = weekStart.toISOString().split('T')[0];
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);
            periodEnd = weekEnd.toISOString().split('T')[0];
        }

        // Deactivate current budgets
        await Budget.update(
            { isActive: false },
            {
                where: {
                    userId: req.userId,
                    periodType,
                    isActive: true
                }
            }
        );

        res.json({
            success: true,
            message: 'Budget reset successfully. Create a new budget for the current period.',
            data: { periodStart, periodEnd }
        });
    } catch (error) {
        console.error('Reset budget error:', error);
        res.status(500).json({
            success: false,
            message: 'Error resetting budget',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

module.exports = {
    createOrUpdateBudget,
    getCurrentBudget,
    getBudgetTracking,
    getAllBudgets,
    deleteBudget,
    createRecurringExpense,
    getRecurringExpenses,
    updateRecurringExpense,
    deleteRecurringExpense,
    createSavingsGoal,
    getSavingsGoals,
    updateSavingsGoal,
    deleteSavingsGoal,
    resetBudget
};

