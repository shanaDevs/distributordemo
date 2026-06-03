const { BudgetPlan, BudgetPlanMember, BudgetPlanExpense, BudgetPlanCategory, User, Category } = require('../models');
const { Op } = require('sequelize');
const { Sequelize } = require('sequelize');
const { validationResult } = require('express-validator');
const path = require('path');

// Helper function to calculate member allocations
const calculateMemberAllocations = async (budgetPlanId) => {
    const budgetPlan = await BudgetPlan.findByPk(budgetPlanId, {
        include: [{ model: BudgetPlanMember, as: 'members' }]
    });

    if (!budgetPlan) return;

    const members = budgetPlan.members;
    const totalBudget = parseFloat(budgetPlan.totalBudget);

    // Separate members by sharing type
    const fixedMembers = members.filter(m => m.sharingType === 'fixed');
    const equalMembers = members.filter(m => m.sharingType === 'equal');

    // Calculate total fixed amounts
    const totalFixedAmounts = fixedMembers.reduce((sum, member) => {
        return sum + parseFloat(member.fixedAmount || 0);
    }, 0);

    // Remaining budget after fixed amounts
    const remainingBudget = totalBudget - totalFixedAmounts;

    // Calculate equal share for members with equal sharing type
    const equalShare = equalMembers.length > 0 ? remainingBudget / equalMembers.length : 0;

    // Update allocations for all members
    for (const member of members) {
        let allocatedAmount;

        if (member.sharingType === 'fixed') {
            // For fixed sharing, use the fixed amount
            allocatedAmount = parseFloat(member.fixedAmount || 0);
        } else {
            // For equal sharing, use the calculated equal share
            allocatedAmount = equalShare;
        }

        const totalExpenses = parseFloat(member.totalExpenses || 0);
        const remainingBalance = allocatedAmount - totalExpenses;

        await member.update({
            allocatedAmount,
            remainingBalance: Math.max(0, remainingBalance)
        });
    }

    // Recalculate total expenses for each member
    await recalculateMemberExpenses(budgetPlanId);
};

// Helper function to recalculate member expenses
const recalculateMemberExpenses = async (budgetPlanId) => {
    const members = await BudgetPlanMember.findAll({ where: { budgetPlanId } });

    for (const member of members) {
        const totalExpenses = await BudgetPlanExpense.sum('amount', {
            where: {
                budgetPlanId,
                userId: member.userId,
                status: 'approved'
            }
        });

        const totalExpensesAmount = parseFloat(totalExpenses || 0);
        const allocatedAmount = parseFloat(member.allocatedAmount || 0);
        const remainingBalance = allocatedAmount - totalExpensesAmount;

        await member.update({
            totalExpenses: totalExpensesAmount,
            remainingBalance: Math.max(0, remainingBalance)
        });
    }
};

// Create a new budget plan
const createBudgetPlan = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
        }

        const { name, description, totalBudget, income, savingsGoal, categories } = req.body;

        // Calculate total budget from categories if not provided
        let calculatedTotalBudget = null;
        if (totalBudget) {
            calculatedTotalBudget = parseFloat(totalBudget);
        } else if (categories && categories.length > 0) {
            calculatedTotalBudget = categories.reduce((sum, cat) => sum + parseFloat(cat.allocatedAmount || 0), 0);
        }

        const budgetPlan = await BudgetPlan.create({
            creatorId: req.userId,
            name,
            description: description || null,
            totalBudget: calculatedTotalBudget,
            income: income ? parseFloat(income) : null,
            savingsGoal: savingsGoal ? parseFloat(savingsGoal) : null,
            status: 'active'
        });

        // Add categories if provided
        if (categories && categories.length > 0) {
            const budgetPlanCategories = categories.map(cat => ({
                budgetPlanId: budgetPlan.id,
                categoryId: parseInt(cat.categoryId),
                allocatedAmount: parseFloat(cat.allocatedAmount || 0),
                remark: cat.remark || null
            }));
            await BudgetPlanCategory.bulkCreate(budgetPlanCategories);
        }

        // Add creator as a member with equal sharing by default
        await BudgetPlanMember.create({
            budgetPlanId: budgetPlan.id,
            userId: req.userId,
            sharingType: 'equal',
            allocatedAmount: 0,
            totalExpenses: 0,
            remainingBalance: 0
        });

        // Calculate allocations
        await calculateMemberAllocations(budgetPlan.id);

        const completeBudgetPlan = await BudgetPlan.findByPk(budgetPlan.id, {
            include: [
                { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
                {
                    model: BudgetPlanMember,
                    as: 'members',
                    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
                },
                {
                    model: BudgetPlanCategory,
                    as: 'categories',
                    include: [{ model: Category, as: 'category' }]
                }
            ]
        });

        res.status(201).json({
            success: true,
            message: 'Budget plan created successfully',
            data: { budgetPlan: completeBudgetPlan }
        });
    } catch (error) {
        console.error('Create budget plan error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating budget plan',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Get all budget plans for the user (as creator or member)
const getBudgetPlans = async (req, res) => {
    try {
        const { status } = req.query;

        // First, get budget plans where user is creator
        const creatorWhere = { creatorId: req.userId };
        if (status) {
            creatorWhere.status = status;
        }

        const creatorPlans = await BudgetPlan.findAll({
            where: creatorWhere,
            include: [
                { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
                {
                    model: BudgetPlanMember,
                    as: 'members',
                    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
                },
                {
                    model: BudgetPlanCategory,
                    as: 'categories',
                    include: [{ model: Category, as: 'category' }]
                }
            ],
            order: [['createdAt', 'DESC']]
        });

        // Then, get budget plans where user is a member
        const memberPlans = await BudgetPlanMember.findAll({
            where: { userId: req.userId },
            include: [
                {
                    model: BudgetPlan,
                    as: 'budgetPlan',
                    where: status ? { status } : {},
                    include: [
                        { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
                        {
                            model: BudgetPlanMember,
                            as: 'members',
                            include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
                        },
                        {
                            model: BudgetPlanCategory,
                            as: 'categories',
                            include: [{ model: Category, as: 'category' }]
                        }
                    ]
                }
            ]
        });

        // Combine and deduplicate
        const planMap = new Map();

        creatorPlans.forEach(plan => {
            planMap.set(plan.id, plan);
        });

        memberPlans.forEach(member => {
            if (member.budgetPlan && !planMap.has(member.budgetPlan.id)) {
                planMap.set(member.budgetPlan.id, member.budgetPlan);
            }
        });

        const budgetPlans = Array.from(planMap.values());

        res.json({
            success: true,
            data: { budgetPlans }
        });
    } catch (error) {
        console.error('Get budget plans error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching budget plans',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Get a single budget plan
const getBudgetPlan = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId, {
            include: [
                { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
                {
                    model: BudgetPlanMember,
                    as: 'members',
                    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
                },
                {
                    model: BudgetPlanCategory,
                    as: 'categories',
                    include: [{ model: Category, as: 'category' }]
                },
                {
                    model: BudgetPlanExpense,
                    as: 'expenses',
                    include: [
                        { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
                        { model: Category, as: 'category' }
                    ],
                    order: [['createdAt', 'DESC']]
                }
            ]
        });

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is creator or member
        const isCreator = budgetPlan.creatorId === req.userId;
        const isMember = budgetPlan.members.some(m => m.userId === req.userId);

        if (!isCreator && !isMember) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You are not a member of this budget plan.'
            });
        }

        // Calculate analytics
        const totalBudget = parseFloat(budgetPlan.totalBudget || 0);
        const totalFromCategories = budgetPlan.categories?.reduce((sum, cat) =>
            sum + parseFloat(cat.allocatedAmount || 0), 0) || 0;
        const finalTotalBudget = totalBudget || totalFromCategories;

        // Calculate total spent from approved expenses
        const totalSpent = budgetPlan.expenses?.filter(e => e.status === 'approved')
            .reduce((sum, exp) => sum + parseFloat(exp.amount || 0), 0) || 0;

        // Calculate spending by category
        const categorySpending = {};
        budgetPlan.expenses?.filter(e => e.status === 'approved').forEach(expense => {
            const catId = expense.categoryId;
            if (!categorySpending[catId]) {
                categorySpending[catId] = {
                    categoryId: catId,
                    categoryName: expense.category.name,
                    allocated: 0,
                    spent: 0,
                    expenses: []
                };
            }
            categorySpending[catId].spent += parseFloat(expense.amount || 0);
            categorySpending[catId].expenses.push(expense);
        });

        // Add allocated amounts from budget plan categories
        budgetPlan.categories?.forEach(cat => {
            if (!categorySpending[cat.categoryId]) {
                categorySpending[cat.categoryId] = {
                    categoryId: cat.categoryId,
                    categoryName: cat.category.name,
                    allocated: 0,
                    spent: 0,
                    expenses: []
                };
            }
            categorySpending[cat.categoryId].allocated = parseFloat(cat.allocatedAmount || 0);
        });

        // Calculate total settlement amount from members (this is the income)
        const totalSettlementAmount = budgetPlan.members?.reduce((sum, member) =>
            sum + parseFloat(member.settledAmount || 0), 0) || 0;

        const income = totalSettlementAmount; // Use settlement amount as income
        const totalBudgeted = finalTotalBudget;
        const remainingBudget = finalTotalBudget - totalSpent;
        const difference = income - totalSpent; // Difference between income (settlement) and total spent

        // Calculate progress percentage
        const progressPercentage = finalTotalBudget > 0
            ? Math.min(100, (totalSpent / finalTotalBudget) * 100)
            : 0;

        const analytics = {
            income, // This is now the total settlement amount
            totalBudget: finalTotalBudget,
            totalBudgeted,
            totalSpent,
            remainingBudget,
            difference, // Difference between income (settlement) and total spent
            progressPercentage,
            categorySpending: Object.values(categorySpending)
        };

        res.json({
            success: true,
            data: { budgetPlan, analytics }
        });
    } catch (error) {
        console.error('Get budget plan error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching budget plan',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Add a member to the budget plan
const addMember = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;
        const { userId, sharingType, fixedAmount } = req.body;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is the creator
        if (budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'Only the creator can add members'
            });
        }

        // Check if user exists
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Check if user is already a member
        const existingMember = await BudgetPlanMember.findOne({
            where: { budgetPlanId, userId }
        });

        if (existingMember) {
            return res.status(400).json({
                success: false,
                message: 'User is already a member of this budget plan'
            });
        }

        // Create member
        const member = await BudgetPlanMember.create({
            budgetPlanId,
            userId,
            sharingType: sharingType || 'equal',
            fixedAmount: fixedAmount ? parseFloat(fixedAmount) : null,
            allocatedAmount: 0,
            totalExpenses: 0,
            remainingBalance: 0
        });

        // Recalculate allocations
        await calculateMemberAllocations(budgetPlanId);

        const completeMember = await BudgetPlanMember.findByPk(member.id, {
            include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
        });

        res.status(201).json({
            success: true,
            message: 'Member added successfully',
            data: { member: completeMember }
        });
    } catch (error) {
        console.error('Add member error:', error);
        res.status(500).json({
            success: false,
            message: 'Error adding member',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Update member sharing type and fixed amount
const updateMemberSharing = async (req, res) => {
    try {
        const { budgetPlanId, memberId } = req.params;
        const { sharingType, fixedAmount } = req.body;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is the creator
        if (budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'Only the creator can update member amounts'
            });
        }

        const member = await BudgetPlanMember.findOne({
            where: { id: memberId, budgetPlanId }
        });

        if (!member) {
            return res.status(404).json({
                success: false,
                message: 'Member not found'
            });
        }

        const updates = {};
        if (sharingType) {
            updates.sharingType = sharingType;
        }
        if (fixedAmount !== undefined) {
            updates.fixedAmount = fixedAmount ? parseFloat(fixedAmount) : null;
        }

        await member.update(updates);

        // Recalculate allocations
        await calculateMemberAllocations(budgetPlanId);

        const updatedMember = await BudgetPlanMember.findByPk(member.id, {
            include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
        });

        res.json({
            success: true,
            message: 'Member sharing updated successfully',
            data: { member: updatedMember }
        });
    } catch (error) {
        console.error('Update member amount error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating member amount',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Remove a member from the budget plan
const removeMember = async (req, res) => {
    try {
        const { budgetPlanId, memberId } = req.params;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is the creator
        if (budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'Only the creator can remove members'
            });
        }

        const member = await BudgetPlanMember.findOne({
            where: { id: memberId, budgetPlanId }
        });

        if (!member) {
            return res.status(404).json({
                success: false,
                message: 'Member not found'
            });
        }

        // Cannot remove creator
        if (member.userId === budgetPlan.creatorId) {
            return res.status(400).json({
                success: false,
                message: 'Cannot remove the creator from the budget plan'
            });
        }

        await member.destroy();

        // Recalculate allocations
        await calculateMemberAllocations(budgetPlanId);

        res.json({
            success: true,
            message: 'Member removed successfully'
        });
    } catch (error) {
        console.error('Remove member error:', error);
        res.status(500).json({
            success: false,
            message: 'Error removing member',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Add an expense to the budget plan
const addExpense = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;
        const { categoryId, amount, description } = req.body;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is a member
        const member = await BudgetPlanMember.findOne({
            where: { budgetPlanId, userId: req.userId }
        });

        if (!member) {
            return res.status(403).json({
                success: false,
                message: 'You are not a member of this budget plan'
            });
        }

        // Get receipt URL if file was uploaded (Cloudinary URL or local path for backward compatibility)
        const receiptPath = req.file ? (req.file.cloudinaryUrl || req.file.path) : null;

        const expense = await BudgetPlanExpense.create({
            budgetPlanId,
            userId: req.userId,
            categoryId: parseInt(categoryId),
            amount: parseFloat(amount),
            receiptPath,
            description: description || null,
            status: 'pending'
        });

        const completeExpense = await BudgetPlanExpense.findByPk(expense.id, {
            include: [
                { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
                { model: Category, as: 'category' }
            ]
        });

        res.status(201).json({
            success: true,
            message: 'Expense added successfully. Waiting for approval.',
            data: { expense: completeExpense }
        });
    } catch (error) {
        console.error('Add expense error:', error);
        res.status(500).json({
            success: false,
            message: 'Error adding expense',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Approve or reject an expense
const updateExpenseStatus = async (req, res) => {
    try {
        const { budgetPlanId, expenseId } = req.params;
        const { status } = req.body;

        if (!['approved', 'rejected'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid status. Must be "approved" or "rejected"'
            });
        }

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is the creator
        if (budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'Only the creator can approve or reject expenses'
            });
        }

        const expense = await BudgetPlanExpense.findOne({
            where: { id: expenseId, budgetPlanId }
        });

        if (!expense) {
            return res.status(404).json({
                success: false,
                message: 'Expense not found'
            });
        }

        await expense.update({ status });

        // Recalculate member expenses if approved
        if (status === 'approved') {
            await recalculateMemberExpenses(budgetPlanId);
            await calculateMemberAllocations(budgetPlanId);
        }

        const completeExpense = await BudgetPlanExpense.findByPk(expense.id, {
            include: [
                { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
                { model: Category, as: 'category' }
            ]
        });

        res.json({
            success: true,
            message: `Expense ${status} successfully`,
            data: { expense: completeExpense }
        });
    } catch (error) {
        console.error('Update expense status error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating expense status',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Settle payment for a member
const settlePayment = async (req, res) => {
    try {
        const { budgetPlanId, memberId } = req.params;
        const { amount } = req.body;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        const member = await BudgetPlanMember.findOne({
            where: { id: memberId, budgetPlanId }
        });

        if (!member) {
            return res.status(404).json({
                success: false,
                message: 'Member not found'
            });
        }

        // Check if user is the member or creator
        if (member.userId !== req.userId && budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'You can only settle your own payment or be the creator'
            });
        }

        const settleAmount = parseFloat(amount);
        const currentSettled = parseFloat(member.settledAmount || 0);
        const remainingBalance = parseFloat(member.remainingBalance || 0);

        if (settleAmount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Settlement amount must be greater than 0'
            });
        }

        if (settleAmount > remainingBalance) {
            return res.status(400).json({
                success: false,
                message: 'Settlement amount cannot exceed remaining balance'
            });
        }

        await member.update({
            settledAmount: currentSettled + settleAmount,
            remainingBalance: remainingBalance - settleAmount
        });

        const updatedMember = await BudgetPlanMember.findByPk(member.id, {
            include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
        });

        res.json({
            success: true,
            message: 'Payment settled successfully',
            data: { member: updatedMember }
        });
    } catch (error) {
        console.error('Settle payment error:', error);
        res.status(500).json({
            success: false,
            message: 'Error settling payment',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Search users by email or name (for adding members)
const searchUsers = async (req, res) => {
    try {
        const { query } = req.query;

        if (!query || query.length < 2) {
            return res.json({
                success: true,
                data: { users: [] }
            });
        }

        const users = await User.findAll({
            where: {
                [Op.or]: [
                    { email: { [Op.like]: `%${query}%` } },
                    { name: { [Op.like]: `%${query}%` } }
                ]
            },
            attributes: ['id', 'name', 'email'],
            limit: 10
        });

        res.json({
            success: true,
            data: { users }
        });
    } catch (error) {
        console.error('Search users error:', error);
        res.status(500).json({
            success: false,
            message: 'Error searching users',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Update budget plan
const updateBudgetPlan = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;
        const { name, description, totalBudget, income, savingsGoal, status, categories } = req.body;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is the creator
        if (budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'Only the creator can update the budget plan'
            });
        }

        const updates = {};
        if (name) updates.name = name;
        if (description !== undefined) updates.description = description;
        if (totalBudget !== undefined) updates.totalBudget = totalBudget ? parseFloat(totalBudget) : null;
        if (income !== undefined) {
            // Allow 0 as a valid value, only treat null/empty string as 0
            updates.income = (income === null || income === '') ? 0 : parseFloat(income);
        }
        if (savingsGoal !== undefined) {
            // Allow 0 as a valid value, only treat null/empty string as 0
            updates.savingsGoal = (savingsGoal === null || savingsGoal === '') ? 0 : parseFloat(savingsGoal);
        }
        if (status) updates.status = status;

        await budgetPlan.update(updates);

        // Handle categories update if provided
        if (categories && Array.isArray(categories)) {
            // Get all existing categories
            const existingCategories = await BudgetPlanCategory.findAll({
                where: { budgetPlanId }
            });
            const existingCategoryMap = new Map(existingCategories.map(c => [c.id, c]));
            const existingCategoryIdMap = new Map(existingCategories.map(c => [c.categoryId, c]));

            // Process categories: update existing, create new, mark for deletion
            const processedCategoryIds = new Set();
            const categoriesToCreate = [];
            const categoriesToUpdate = [];

            for (const cat of categories) {
                if (!cat.categoryId || !cat.allocatedAmount) continue;

                const categoryId = parseInt(cat.categoryId);
                const allocatedAmount = parseFloat(cat.allocatedAmount || 0);
                const remark = cat.remark || null;

                // If category has an ID, try to find and update it
                if (cat.id) {
                    const existing = existingCategoryMap.get(cat.id);
                    if (existing) {
                        // Update existing category by ID
                        categoriesToUpdate.push({
                            id: existing.id,
                            categoryId,
                            allocatedAmount,
                            remark
                        });
                        processedCategoryIds.add(existing.id);
                    } else {
                        // ID provided but not found - treat as new
                        categoriesToCreate.push({
                            budgetPlanId,
                            categoryId,
                            allocatedAmount,
                            remark
                        });
                    }
                } else {
                    // No ID - check if categoryId already exists
                    const existing = existingCategoryIdMap.get(categoryId);
                    if (existing && !processedCategoryIds.has(existing.id)) {
                        // Update existing category by categoryId
                        categoriesToUpdate.push({
                            id: existing.id,
                            categoryId,
                            allocatedAmount,
                            remark
                        });
                        processedCategoryIds.add(existing.id);
                    } else {
                        // Create new category
                        categoriesToCreate.push({
                            budgetPlanId,
                            categoryId,
                            allocatedAmount,
                            remark
                        });
                    }
                }
            }

            // Update existing categories
            for (const cat of categoriesToUpdate) {
                await BudgetPlanCategory.update(
                    {
                        categoryId: cat.categoryId,
                        allocatedAmount: cat.allocatedAmount,
                        remark: cat.remark
                    },
                    { where: { id: cat.id } }
                );
            }

            // Create new categories
            if (categoriesToCreate.length > 0) {
                await BudgetPlanCategory.bulkCreate(categoriesToCreate);
            }

            // Delete categories that are no longer in the list
            const categoriesToDelete = existingCategories
                .filter(c => !processedCategoryIds.has(c.id))
                .map(c => c.id);

            if (categoriesToDelete.length > 0) {
                await BudgetPlanCategory.destroy({
                    where: { id: { [Op.in]: categoriesToDelete } }
                });
            }

            // Recalculate total budget from categories
            const totalFromCategories = await BudgetPlanCategory.sum('allocatedAmount', {
                where: { budgetPlanId }
            });

            await budgetPlan.update({
                totalBudget: parseFloat(totalFromCategories || 0)
            });
        }

        // Recalculate allocations if budget changed
        if (totalBudget || categories) {
            await calculateMemberAllocations(budgetPlanId);
        }

        const updatedBudgetPlan = await BudgetPlan.findByPk(budgetPlanId, {
            include: [
                { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
                {
                    model: BudgetPlanMember,
                    as: 'members',
                    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
                },
                {
                    model: BudgetPlanCategory,
                    as: 'categories',
                    include: [{ model: Category, as: 'category' }]
                }
            ]
        });

        res.json({
            success: true,
            message: 'Budget plan updated successfully',
            data: { budgetPlan: updatedBudgetPlan }
        });
    } catch (error) {
        console.error('Update budget plan error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating budget plan',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Delete budget plan
const deleteBudgetPlan = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is the creator
        if (budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'Only the creator can delete the budget plan'
            });
        }

        await budgetPlan.destroy();

        res.json({
            success: true,
            message: 'Budget plan deleted successfully'
        });
    } catch (error) {
        console.error('Delete budget plan error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting budget plan',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Add a category to the budget plan
const addCategory = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;
        const { categoryId, allocatedAmount, remark } = req.body;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is the creator
        if (budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'Only the creator can add categories'
            });
        }

        // Check if category already exists
        const existingCategory = await BudgetPlanCategory.findOne({
            where: { budgetPlanId, categoryId }
        });

        if (existingCategory) {
            return res.status(400).json({
                success: false,
                message: 'Category already exists in this budget plan'
            });
        }

        const budgetPlanCategory = await BudgetPlanCategory.create({
            budgetPlanId,
            categoryId: parseInt(categoryId),
            allocatedAmount: parseFloat(allocatedAmount || 0),
            remark: remark || null
        });

        // Recalculate total budget
        const totalFromCategories = await BudgetPlanCategory.sum('allocatedAmount', {
            where: { budgetPlanId }
        });

        await budgetPlan.update({
            totalBudget: parseFloat(totalFromCategories || 0)
        });

        // Recalculate member allocations
        await calculateMemberAllocations(budgetPlanId);

        const completeCategory = await BudgetPlanCategory.findByPk(budgetPlanCategory.id, {
            include: [{ model: Category, as: 'category' }]
        });

        res.status(201).json({
            success: true,
            message: 'Category added successfully',
            data: { category: completeCategory }
        });
    } catch (error) {
        console.error('Add category error:', error);
        res.status(500).json({
            success: false,
            message: 'Error adding category',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Update a category in the budget plan
const updateCategory = async (req, res) => {
    try {
        const { budgetPlanId, categoryId } = req.params;
        const { allocatedAmount, remark } = req.body;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is the creator
        if (budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'Only the creator can update categories'
            });
        }

        const budgetPlanCategory = await BudgetPlanCategory.findOne({
            where: { budgetPlanId, id: categoryId }
        });

        if (!budgetPlanCategory) {
            return res.status(404).json({
                success: false,
                message: 'Category not found in this budget plan'
            });
        }

        const updates = {};
        if (allocatedAmount !== undefined) {
            updates.allocatedAmount = parseFloat(allocatedAmount);
        }
        if (remark !== undefined) {
            updates.remark = remark || null;
        }

        await budgetPlanCategory.update(updates);

        // Recalculate total budget
        const totalFromCategories = await BudgetPlanCategory.sum('allocatedAmount', {
            where: { budgetPlanId }
        });

        await budgetPlan.update({
            totalBudget: parseFloat(totalFromCategories || 0)
        });

        // Recalculate member allocations
        await calculateMemberAllocations(budgetPlanId);

        const updatedCategory = await BudgetPlanCategory.findByPk(budgetPlanCategory.id, {
            include: [{ model: Category, as: 'category' }]
        });

        res.json({
            success: true,
            message: 'Category updated successfully',
            data: { category: updatedCategory }
        });
    } catch (error) {
        console.error('Update category error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating category',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Remove a category from the budget plan
const removeCategory = async (req, res) => {
    try {
        const { budgetPlanId, categoryId } = req.params;

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId);

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Check if user is the creator
        if (budgetPlan.creatorId !== req.userId) {
            return res.status(403).json({
                success: false,
                message: 'Only the creator can remove categories'
            });
        }

        const budgetPlanCategory = await BudgetPlanCategory.findOne({
            where: { budgetPlanId, id: categoryId }
        });

        if (!budgetPlanCategory) {
            return res.status(404).json({
                success: false,
                message: 'Category not found in this budget plan'
            });
        }

        await budgetPlanCategory.destroy();

        // Recalculate total budget
        const totalFromCategories = await BudgetPlanCategory.sum('allocatedAmount', {
            where: { budgetPlanId }
        });

        await budgetPlan.update({
            totalBudget: parseFloat(totalFromCategories || 0)
        });

        // Recalculate member allocations
        await calculateMemberAllocations(budgetPlanId);

        res.json({
            success: true,
            message: 'Category removed successfully'
        });
    } catch (error) {
        console.error('Remove category error:', error);
        res.status(500).json({
            success: false,
            message: 'Error removing category',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

module.exports = {
    createBudgetPlan,
    getBudgetPlans,
    getBudgetPlan,
    addMember,
    updateMemberSharing,
    removeMember,
    addExpense,
    updateExpenseStatus,
    settlePayment,
    searchUsers,
    updateBudgetPlan,
    deleteBudgetPlan,
    addCategory,
    updateCategory,
    removeCategory
};

