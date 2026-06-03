const { BudgetPlan, BudgetPlanMember, BudgetPlanExpense, BudgetPlanCategory, Transaction, Category } = require('../models');
const { Op } = require('sequelize');
const { Sequelize } = require('sequelize');
const { hasFeatureAccess } = require('../utils/aiFeatures');

// Get AI budget suggestions based on spending history
const getBudgetSuggestions = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;

        // Check AI feature access
        if (!hasFeatureAccess(req.user, 'budget_ai_suggestions')) {
            return res.status(403).json({
                success: false,
                message: 'AI Budget Suggestions feature is not enabled for your account. Please contact an administrator.'
            });
        }

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId, {
            include: [
                {
                    model: BudgetPlanCategory,
                    as: 'categories',
                    include: [{ model: Category, as: 'category' }]
                },
                {
                    model: BudgetPlanExpense,
                    as: 'expenses',
                    where: { status: 'approved' },
                    required: false
                }
            ]
        });

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Get user's historical spending from transactions (last 3 months)
        const threeMonthsAgo = new Date();
        threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

        const historicalExpenses = await Transaction.findAll({
            where: {
                userId: req.userId,
                type: 'expense',
                date: {
                    [Op.gte]: threeMonthsAgo
                }
            },
            include: [{ model: Category, as: 'category' }]
        });

        // Calculate average spending per category
        const categoryAverages = {};
        historicalExpenses.forEach(expense => {
            const catId = expense.categoryId;
            const catName = expense.category.name;
            if (!categoryAverages[catId]) {
                categoryAverages[catId] = {
                    categoryId: catId,
                    categoryName: catName,
                    total: 0,
                    count: 0,
                    average: 0
                };
            }
            categoryAverages[catId].total += parseFloat(expense.amount);
            categoryAverages[catId].count += 1;
        });

        // Calculate averages
        Object.keys(categoryAverages).forEach(catId => {
            categoryAverages[catId].average = categoryAverages[catId].total / categoryAverages[catId].count;
        });

        // Get total settlement amount (income)
        const totalSettlement = budgetPlan.members?.reduce((sum, member) => 
            sum + parseFloat(member.settledAmount || 0), 0) || 0;

        // Calculate suggested allocations
        const totalAverageSpending = Object.values(categoryAverages).reduce((sum, cat) => sum + cat.average, 0);
        const suggestions = [];

        // Suggest allocations based on historical averages
        Object.values(categoryAverages).forEach(cat => {
            const percentage = totalAverageSpending > 0 ? (cat.average / totalAverageSpending) * 100 : 0;
            const suggestedAmount = totalSettlement > 0 ? (totalSettlement * percentage) / 100 : cat.average;

            suggestions.push({
                categoryId: cat.categoryId,
                categoryName: cat.categoryName,
                currentAllocation: budgetPlan.categories?.find(c => c.categoryId === cat.categoryId)?.allocatedAmount || 0,
                historicalAverage: cat.average,
                suggestedAmount: Math.round(suggestedAmount * 100) / 100,
                percentage: Math.round(percentage * 10) / 10,
                reason: `Based on your average spending of ${Math.round(cat.average)} per transaction in this category`
            });
        });

        // Add suggestions for categories in budget plan but not in historical data
        budgetPlan.categories?.forEach(bpCat => {
            if (!categoryAverages[bpCat.categoryId]) {
                suggestions.push({
                    categoryId: bpCat.categoryId,
                    categoryName: bpCat.category.name,
                    currentAllocation: bpCat.allocatedAmount,
                    historicalAverage: 0,
                    suggestedAmount: bpCat.allocatedAmount,
                    percentage: 0,
                    reason: 'No historical data available. Keep current allocation or adjust based on needs.'
                });
            }
        });

        res.json({
            success: true,
            data: {
                suggestions,
                totalSettlement,
                totalSuggested: suggestions.reduce((sum, s) => sum + s.suggestedAmount, 0),
                summary: {
                    message: `Based on your spending patterns over the last 3 months, here are suggested budget allocations.`,
                    totalCategories: suggestions.length,
                    categoriesWithHistory: Object.keys(categoryAverages).length
                }
            }
        });
    } catch (error) {
        console.error('Get budget suggestions error:', error);
        res.status(500).json({
            success: false,
            message: 'Error generating budget suggestions',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Get budget optimization recommendations
const getBudgetOptimization = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;

        // Check AI feature access
        if (!hasFeatureAccess(req.user, 'budget_ai_optimization')) {
            return res.status(403).json({
                success: false,
                message: 'AI Budget Optimization feature is not enabled for your account. Please contact an administrator.'
            });
        }

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId, {
            include: [
                {
                    model: BudgetPlanCategory,
                    as: 'categories',
                    include: [{ model: Category, as: 'category' }]
                },
                {
                    model: BudgetPlanExpense,
                    as: 'expenses',
                    where: { status: 'approved' },
                    required: false
                }
            ]
        });

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        const totalBudget = parseFloat(budgetPlan.totalBudget || 0);
        const totalSpent = budgetPlan.expenses?.reduce((sum, exp) => sum + parseFloat(exp.amount || 0), 0) || 0;
        const totalSettlement = budgetPlan.members?.reduce((sum, member) => 
            sum + parseFloat(member.settledAmount || 0), 0) || 0;

        // Analyze category spending
        const categoryAnalysis = [];
        budgetPlan.categories?.forEach(bpCat => {
            const categoryExpenses = budgetPlan.expenses?.filter(exp => exp.categoryId === bpCat.categoryId) || [];
            const categorySpent = categoryExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount || 0), 0);
            const allocated = parseFloat(bpCat.allocatedAmount || 0);
            const utilization = allocated > 0 ? (categorySpent / allocated) * 100 : 0;
            const remaining = allocated - categorySpent;

            categoryAnalysis.push({
                categoryId: bpCat.categoryId,
                categoryName: bpCat.category.name,
                allocated,
                spent: categorySpent,
                remaining,
                utilization: Math.round(utilization * 10) / 10,
                expenseCount: categoryExpenses.length
            });
        });

        // Generate optimization recommendations
        const optimizations = [];

        // Check for over-allocated categories (low utilization)
        categoryAnalysis.forEach(cat => {
            if (cat.utilization < 50 && cat.allocated > 0) {
                const potentialSavings = cat.allocated * 0.3; // Suggest reducing by 30%
                optimizations.push({
                    type: 'over_allocated',
                    categoryId: cat.categoryId,
                    categoryName: cat.categoryName,
                    currentAllocation: cat.allocated,
                    suggestedReduction: Math.round(potentialSavings * 100) / 100,
                    newSuggestedAmount: Math.round((cat.allocated - potentialSavings) * 100) / 100,
                    reason: `Only ${cat.utilization}% utilized. Consider reducing allocation to free up funds.`,
                    potentialSavings: Math.round(potentialSavings * 100) / 100
                });
            }
        });

        // Check for under-allocated categories (high utilization or overspending)
        categoryAnalysis.forEach(cat => {
            if (cat.utilization > 90 || cat.remaining < 0) {
                const neededIncrease = cat.remaining < 0 ? Math.abs(cat.remaining) : cat.allocated * 0.2;
                optimizations.push({
                    type: 'under_allocated',
                    categoryId: cat.categoryId,
                    categoryName: cat.categoryName,
                    currentAllocation: cat.allocated,
                    suggestedIncrease: Math.round(neededIncrease * 100) / 100,
                    newSuggestedAmount: Math.round((cat.allocated + neededIncrease) * 100) / 100,
                    reason: cat.remaining < 0 
                        ? `Overspending detected. Increase allocation to cover expenses.`
                        : `High utilization (${cat.utilization}%). Consider increasing allocation.`,
                    urgency: cat.remaining < 0 ? 'high' : 'medium'
                });
            }
        });

        // Overall budget health
        const budgetHealth = totalBudget > 0 
            ? ((totalBudget - totalSpent) / totalBudget) * 100 
            : 0;
        
        const totalOptimizationSavings = optimizations
            .filter(opt => opt.type === 'over_allocated')
            .reduce((sum, opt) => sum + opt.potentialSavings, 0);

        res.json({
            success: true,
            data: {
                optimizations,
                budgetHealth: Math.round(budgetHealth * 10) / 10,
                totalBudget,
                totalSpent,
                totalSettlement,
                totalOptimizationSavings: Math.round(totalOptimizationSavings * 100) / 100,
                categoryAnalysis,
                summary: {
                    totalOptimizations: optimizations.length,
                    overAllocated: optimizations.filter(opt => opt.type === 'over_allocated').length,
                    underAllocated: optimizations.filter(opt => opt.type === 'under_allocated').length,
                    healthStatus: budgetHealth > 30 ? 'healthy' : budgetHealth > 10 ? 'moderate' : 'critical'
                }
            }
        });
    } catch (error) {
        console.error('Get budget optimization error:', error);
        res.status(500).json({
            success: false,
            message: 'Error generating budget optimization',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Get expense forecasting
const getExpenseForecasting = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;

        // Check AI feature access
        if (!hasFeatureAccess(req.user, 'budget_ai_forecasting')) {
            return res.status(403).json({
                success: false,
                message: 'AI Expense Forecasting feature is not enabled for your account. Please contact an administrator.'
            });
        }

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId, {
            include: [
                {
                    model: BudgetPlanCategory,
                    as: 'categories',
                    include: [{ model: Category, as: 'category' }]
                },
                {
                    model: BudgetPlanExpense,
                    as: 'expenses',
                    where: { status: 'approved' },
                    required: false
                }
            ]
        });

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Get historical spending patterns
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

        const historicalExpenses = await Transaction.findAll({
            where: {
                userId: req.userId,
                type: 'expense',
                date: {
                    [Op.gte]: sixMonthsAgo
                }
            },
            include: [{ model: Category, as: 'category' }],
            order: [['date', 'ASC']]
        });

        // Calculate monthly spending trends
        const monthlySpending = {};
        historicalExpenses.forEach(expense => {
            // Handle date - could be Date object or string
            const dateObj = expense.date instanceof Date ? expense.date : new Date(expense.date);
            const monthKey = dateObj.toISOString().substring(0, 7); // YYYY-MM
            if (!monthlySpending[monthKey]) {
                monthlySpending[monthKey] = 0;
            }
            monthlySpending[monthKey] += parseFloat(expense.amount);
        });

        // Calculate average monthly spending
        const monthlyValues = Object.values(monthlySpending);
        const averageMonthly = monthlyValues.length > 0
            ? monthlyValues.reduce((sum, val) => sum + val, 0) / monthlyValues.length
            : 0;

        // Calculate trend (increasing/decreasing)
        const months = Object.keys(monthlySpending).sort();
        let trend = 'stable';
        if (months.length >= 2) {
            const recent = monthlySpending[months[months.length - 1]];
            const previous = monthlySpending[months[months.length - 2]];
            if (recent > previous * 1.1) trend = 'increasing';
            else if (recent < previous * 0.9) trend = 'decreasing';
        }

        // Forecast next month
        const forecastedAmount = averageMonthly;
        const currentSpent = budgetPlan.expenses?.reduce((sum, exp) => sum + parseFloat(exp.amount || 0), 0) || 0;
        const totalBudget = parseFloat(budgetPlan.totalBudget || 0);
        const projectedRemaining = totalBudget - currentSpent - forecastedAmount;

        // Category-wise forecasting
        const categoryForecasts = [];
        budgetPlan.categories?.forEach(bpCat => {
            const categoryExpenses = budgetPlan.expenses?.filter(exp => exp.categoryId === bpCat.categoryId) || [];
            const categorySpent = categoryExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount || 0), 0);
            const allocated = parseFloat(bpCat.allocatedAmount || 0);
            
            // Simple forecast: average of current spending
            const avgPerExpense = categoryExpenses.length > 0 ? categorySpent / categoryExpenses.length : 0;
            const forecastedCategory = avgPerExpense * 4; // Estimate 4 more expenses this month
            
            categoryForecasts.push({
                categoryId: bpCat.categoryId,
                categoryName: bpCat.category.name,
                allocated,
                currentSpent: categorySpent,
                forecastedSpending: Math.round(forecastedCategory * 100) / 100,
                projectedRemaining: Math.round((allocated - categorySpent - forecastedCategory) * 100) / 100,
                riskLevel: (categorySpent + forecastedCategory) > allocated ? 'high' : 
                          (categorySpent + forecastedCategory) > allocated * 0.8 ? 'medium' : 'low'
            });
        });

        res.json({
            success: true,
            data: {
                forecast: {
                    averageMonthlySpending: Math.round(averageMonthly * 100) / 100,
                    trend,
                    forecastedNextMonth: Math.round(forecastedAmount * 100) / 100,
                    currentSpent: Math.round(currentSpent * 100) / 100,
                    totalBudget: Math.round(totalBudget * 100) / 100,
                    projectedRemaining: Math.round(projectedRemaining * 100) / 100,
                    riskLevel: projectedRemaining < 0 ? 'high' : projectedRemaining < totalBudget * 0.1 ? 'medium' : 'low'
                },
                categoryForecasts,
                monthlyTrend: Object.keys(monthlySpending).map(month => ({
                    month,
                    amount: Math.round(monthlySpending[month] * 100) / 100
                })).sort((a, b) => a.month.localeCompare(b.month))
            }
        });
    } catch (error) {
        console.error('Get expense forecasting error:', error);
        res.status(500).json({
            success: false,
            message: 'Error generating expense forecast',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Get smart overspending alerts
const getSmartOverspendingAlerts = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;

        // Check AI feature access
        if (!hasFeatureAccess(req.user, 'budget_ai_overspending_alerts')) {
            return res.status(403).json({
                success: false,
                message: 'AI Smart Overspending Alerts feature is not enabled for your account. Please contact an administrator.'
            });
        }

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId, {
            include: [
                {
                    model: BudgetPlanCategory,
                    as: 'categories',
                    include: [{ model: Category, as: 'category' }]
                },
                {
                    model: BudgetPlanExpense,
                    as: 'expenses',
                    where: { status: 'approved' },
                    required: false
                }
            ]
        });

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Get current date info
        const now = new Date();
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const dayOfMonth = now.getDate();
        const daysRemaining = daysInMonth - dayOfMonth;
        const progressThroughMonth = dayOfMonth / daysInMonth;
        const expectedUtilization = progressThroughMonth * 100; // Expected utilization based on progress through month

        // Analyze spending velocity
        const alerts = [];
        budgetPlan.categories?.forEach(bpCat => {
            const categoryExpenses = budgetPlan.expenses?.filter(exp => exp.categoryId === bpCat.categoryId) || [];
            const categorySpent = categoryExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount || 0), 0);
            const allocated = parseFloat(bpCat.allocatedAmount || 0);
            
            if (allocated > 0) {
                const utilization = (categorySpent / allocated) * 100;
                const spendingVelocity = utilization / (progressThroughMonth * 100); // > 1 means spending faster than expected
                
                // Projected spending based on current velocity
                const projectedTotal = spendingVelocity > 0 ? categorySpent / progressThroughMonth : 0;
                const projectedOverspend = projectedTotal - allocated;

                if (spendingVelocity > 1.2 || utilization > expectedUtilization * 1.2) {
                    alerts.push({
                        categoryId: bpCat.categoryId,
                        categoryName: bpCat.category.name,
                        severity: projectedOverspend > allocated * 0.2 ? 'critical' : 'warning',
                        currentSpent: Math.round(categorySpent * 100) / 100,
                        allocated: Math.round(allocated * 100) / 100,
                        utilization: Math.round(utilization * 10) / 10,
                        expectedUtilization: Math.round(expectedUtilization * 10) / 10,
                        spendingVelocity: Math.round(spendingVelocity * 100) / 100,
                        projectedTotal: Math.round(projectedTotal * 100) / 100,
                        projectedOverspend: Math.round(projectedOverspend * 100) / 100,
                        daysRemaining,
                        message: spendingVelocity > 1.5 
                            ? `Spending at ${Math.round(spendingVelocity * 100)}% of expected rate. Projected overspend: ${Math.round(projectedOverspend * 100) / 100}`
                            : `Spending faster than expected. At current rate, you may exceed budget by ${Math.round(projectedOverspend * 100) / 100}`
                    });
                }
            }
        });

        // Overall budget alert
        const totalSpent = budgetPlan.expenses?.reduce((sum, exp) => sum + parseFloat(exp.amount || 0), 0) || 0;
        const totalBudget = parseFloat(budgetPlan.totalBudget || 0);
        const totalUtilization = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;
        const totalSpendingVelocity = totalUtilization / (progressThroughMonth * 100);
        const projectedTotalSpending = totalSpendingVelocity > 0 ? totalSpent / progressThroughMonth : 0;
        const projectedTotalOverspend = projectedTotalSpending - totalBudget;

        if (totalSpendingVelocity > 1.1 || totalUtilization > expectedUtilization * 1.1) {
            alerts.unshift({
                categoryId: null,
                categoryName: 'Overall Budget',
                severity: projectedTotalOverspend > totalBudget * 0.1 ? 'critical' : 'warning',
                currentSpent: Math.round(totalSpent * 100) / 100,
                allocated: Math.round(totalBudget * 100) / 100,
                utilization: Math.round(totalUtilization * 10) / 10,
                expectedUtilization: Math.round(expectedUtilization * 10) / 10,
                spendingVelocity: Math.round(totalSpendingVelocity * 100) / 100,
                projectedTotal: Math.round(projectedTotalSpending * 100) / 100,
                projectedOverspend: Math.round(projectedTotalOverspend * 100) / 100,
                daysRemaining,
                message: `Overall budget spending at ${Math.round(totalSpendingVelocity * 100)}% of expected rate. ${projectedTotalOverspend > 0 ? `Projected overspend: ${Math.round(projectedTotalOverspend * 100) / 100}` : 'On track but monitor closely'}`
            });
        }

        res.json({
            success: true,
            data: {
                alerts,
                summary: {
                    totalAlerts: alerts.length,
                    criticalAlerts: alerts.filter(a => a.severity === 'critical').length,
                    warningAlerts: alerts.filter(a => a.severity === 'warning').length,
                    daysRemaining,
                    progressThroughMonth: Math.round(progressThroughMonth * 100)
                }
            }
        });
    } catch (error) {
        console.error('Get smart overspending alerts error:', error);
        res.status(500).json({
            success: false,
            message: 'Error generating smart alerts',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Get category analysis
const getCategoryAnalysis = async (req, res) => {
    try {
        const { budgetPlanId } = req.params;

        // Check AI feature access
        if (!hasFeatureAccess(req.user, 'budget_ai_category_analysis')) {
            return res.status(403).json({
                success: false,
                message: 'AI Category Analysis feature is not enabled for your account. Please contact an administrator.'
            });
        }

        const budgetPlan = await BudgetPlan.findByPk(budgetPlanId, {
            include: [
                {
                    model: BudgetPlanCategory,
                    as: 'categories',
                    include: [{ model: Category, as: 'category' }]
                },
                {
                    model: BudgetPlanExpense,
                    as: 'expenses',
                    where: { status: 'approved' },
                    required: false
                }
            ]
        });

        if (!budgetPlan) {
            return res.status(404).json({
                success: false,
                message: 'Budget plan not found'
            });
        }

        // Get historical category spending
        const threeMonthsAgo = new Date();
        threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

        const historicalExpenses = await Transaction.findAll({
            where: {
                userId: req.userId,
                type: 'expense',
                date: {
                    [Op.gte]: threeMonthsAgo
                }
            },
            include: [{ model: Category, as: 'category' }]
        });

        // Analyze each category
        const analysis = [];
        budgetPlan.categories?.forEach(bpCat => {
            const categoryExpenses = budgetPlan.expenses?.filter(exp => exp.categoryId === bpCat.categoryId) || [];
            const categorySpent = categoryExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount || 0), 0);
            const allocated = parseFloat(bpCat.allocatedAmount || 0);
            
            // Historical data for this category
            const historicalCategoryExpenses = historicalExpenses.filter(exp => exp.categoryId === bpCat.categoryId);
            const historicalTotal = historicalCategoryExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount), 0);
            const historicalAverage = historicalCategoryExpenses.length > 0 
                ? historicalTotal / historicalCategoryExpenses.length 
                : 0;
            const historicalMonthly = historicalTotal / 3; // Average per month over 3 months

            // Compare current vs historical
            const currentVsHistorical = allocated > 0 ? ((categorySpent / allocated) * 100) : 0;
            const trend = categorySpent > historicalMonthly * 1.1 ? 'increasing' :
                         categorySpent < historicalMonthly * 0.9 ? 'decreasing' : 'stable';

            // Recommendations
            const recommendations = [];
            if (categorySpent > allocated) {
                recommendations.push({
                    type: 'overspending',
                    message: `Currently overspending by ${Math.round((categorySpent - allocated) * 100) / 100}. Consider reducing expenses or increasing allocation.`
                });
            }
            if (trend === 'increasing' && categorySpent < allocated * 0.8) {
                recommendations.push({
                    type: 'trend_warning',
                    message: `Spending trend is increasing compared to historical data. Monitor closely.`
                });
            }
            if (allocated > historicalMonthly * 1.5) {
                recommendations.push({
                    type: 'over_allocation',
                    message: `Allocation is significantly higher than historical spending. Consider reallocating to other categories.`
                });
            }

            analysis.push({
                categoryId: bpCat.categoryId,
                categoryName: bpCat.category.name,
                allocated: Math.round(allocated * 100) / 100,
                currentSpent: Math.round(categorySpent * 100) / 100,
                remaining: Math.round((allocated - categorySpent) * 100) / 100,
                utilization: allocated > 0 ? Math.round((categorySpent / allocated) * 100 * 10) / 10 : 0,
                historicalAverage: Math.round(historicalAverage * 100) / 100,
                historicalMonthly: Math.round(historicalMonthly * 100) / 100,
                transactionCount: categoryExpenses.length,
                historicalTransactionCount: historicalCategoryExpenses.length,
                trend,
                currentVsHistorical: Math.round(currentVsHistorical * 10) / 10,
                recommendations,
                healthScore: categorySpent <= allocated && trend !== 'increasing' ? 'good' :
                           categorySpent <= allocated * 1.1 && trend === 'stable' ? 'fair' : 'poor'
            });
        });

        // Overall insights
        const totalAllocated = analysis.reduce((sum, a) => sum + a.allocated, 0);
        const totalSpent = analysis.reduce((sum, a) => sum + a.currentSpent, 0);
        const totalHistorical = analysis.reduce((sum, a) => sum + a.historicalMonthly, 0);

        res.json({
            success: true,
            data: {
                analysis,
                insights: {
                    totalCategories: analysis.length,
                    categoriesOnTrack: analysis.filter(a => a.healthScore === 'good').length,
                    categoriesAtRisk: analysis.filter(a => a.healthScore === 'poor').length,
                    totalAllocated: Math.round(totalAllocated * 100) / 100,
                    totalSpent: Math.round(totalSpent * 100) / 100,
                    totalHistorical: Math.round(totalHistorical * 100) / 100,
                    overallTrend: totalSpent > totalHistorical * 1.1 ? 'increasing' :
                                 totalSpent < totalHistorical * 0.9 ? 'decreasing' : 'stable'
                }
            }
        });
    } catch (error) {
        console.error('Get category analysis error:', error);
        res.status(500).json({
            success: false,
            message: 'Error generating category analysis',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

module.exports = {
    getBudgetSuggestions,
    getBudgetOptimization,
    getExpenseForecasting,
    getSmartOverspendingAlerts,
    getCategoryAnalysis
};

