const { Transaction, BillItem, Loan, Category } = require('../models');
const { Op, fn, col, literal } = require('sequelize');
const logger = require('../config/logger');
const globalContext = require('../config/global-context');

// Constants for data limits
const MAX_DATE_RANGE_DAYS = 730; // 2 years max
const MAX_TRANSACTIONS_LIMIT = 10000; // Max transactions to process
const MAX_RESULT_ITEMS = 100; // Max items in result arrays
const MAX_BILL_ITEMS_LIMIT = 5000; // Max bill items to process

/**
 * Validate and adjust date range to prevent overflow
 */
function validateDateRange(startDate, endDate) {
    const end = endDate ? new Date(endDate) : new Date();
    const start = startDate ? new Date(startDate) : new Date(end.getFullYear(), end.getMonth() - 12, 1); // Default to 12 months

    // Limit to max range
    const maxStart = new Date(end);
    maxStart.setDate(maxStart.getDate() - MAX_DATE_RANGE_DAYS);

    if (start < maxStart) {
        return {
            startDate: maxStart.toISOString().split('T')[0],
            endDate: end.toISOString().split('T')[0]
        };
    }

    return {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0]
    };
}

/**
 * Get expense pattern analysis
 */
const getExpensePatterns = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const userId = req.userId;

        // Validate and limit date range
        const { startDate: validStart, endDate: validEnd } = validateDateRange(startDate, endDate);

        // Use database aggregation for category breakdown (more efficient)
        const categoryBreakdown = await Transaction.findAll({
            where: {
                userId,
                type: 'expense',
                date: {
                    [Op.between]: [validStart, validEnd]
                }
            },
            attributes: [
                [fn('SUM', literal('`Transaction`.`amount`')), 'total'],
                [fn('COUNT', literal('DISTINCT `Transaction`.`id`')), 'count'],
                [col('category.name'), 'categoryName']
            ],
            include: [{
                model: Category,
                as: 'category',
                attributes: []
            }],
            group: [col('category.id'), col('category.name')],
            raw: true,
            limit: MAX_RESULT_ITEMS
        });

        // Convert to object format
        const categoryExpenses = {};
        categoryBreakdown.forEach((row) => {
            const catName = row.categoryName || 'Unknown';
            categoryExpenses[catName] = {
                total: parseFloat(row.total || 0),
                count: parseInt(row.count || 0),
                transactions: [] // Don't store full transaction arrays
            };
        });

        // Get monthly aggregation using database
        const monthlyData = await Transaction.findAll({
            where: {
                userId,
                type: 'expense',
                date: {
                    [Op.between]: [validStart, validEnd]
                }
            },
            attributes: [
                [fn('DATE_FORMAT', col('date'), '%Y-%m'), 'month'],
                [fn('SUM', col('amount')), 'total']
            ],
            group: [literal('DATE_FORMAT(date, "%Y-%m")')],
            order: [[literal('DATE_FORMAT(date, "%Y-%m")'), 'ASC']],
            raw: true,
            limit: 24 // Max 24 months
        });

        // Month-to-month comparison
        const monthlyExpenses = {};
        monthlyData.forEach((row) => {
            monthlyExpenses[row.month] = parseFloat(row.total || 0);
        });

        const months = Object.keys(monthlyExpenses).sort();
        const monthComparisons = [];
        for (let i = 1; i < months.length && i < MAX_RESULT_ITEMS; i++) {
            const current = monthlyExpenses[months[i]];
            const previous = monthlyExpenses[months[i - 1]];
            const change = previous > 0 ? ((current - previous) / previous) * 100 : 0;
            monthComparisons.push({
                month: months[i],
                amount: current,
                previousAmount: previous,
                change: parseFloat(change.toFixed(2)),
                changeType: change > 0 ? 'increase' : 'decrease'
            });
        }

        // Peak spending periods - use database aggregation
        const dayOfWeekData = await Transaction.findAll({
            where: {
                userId,
                type: 'expense',
                date: {
                    [Op.between]: [validStart, validEnd]
                }
            },
            attributes: [
                [fn('DAYOFWEEK', col('date')), 'dayOfWeek'],
                [fn('SUM', col('amount')), 'total']
            ],
            group: [literal('DAYOFWEEK(date)')],
            raw: true,
            limit: 7
        });

        const dayOfWeekExpenses = {};
        dayOfWeekData.forEach((row) => {
            dayOfWeekExpenses[row.dayOfWeek] = parseFloat(row.total || 0);
        });

        // Weekly expenses - sample data for efficiency
        const weeklyData = await Transaction.findAll({
            where: {
                userId,
                type: 'expense',
                date: {
                    [Op.between]: [validStart, validEnd]
                }
            },
            attributes: [
                [fn('YEARWEEK', col('date')), 'week'],
                [fn('SUM', col('amount')), 'total']
            ],
            group: [literal('YEARWEEK(date)')],
            order: [[literal('YEARWEEK(date)'), 'ASC']],
            raw: true,
            limit: 52 // Max 52 weeks
        });

        const weeklyExpenses = {};
        weeklyData.forEach((row) => {
            weeklyExpenses[`${row.week}`] = parseFloat(row.total || 0);
        });

        // Fixed vs Variable expenses - use sampling for large datasets
        const transactionCount = await Transaction.count({
            where: {
                userId,
                type: 'expense',
                date: {
                    [Op.between]: [validStart, validEnd]
                }
            }
        });

        let sampleTransactions = [];
        if (transactionCount > MAX_TRANSACTIONS_LIMIT) {
            // Sample transactions for large datasets
            sampleTransactions = await Transaction.findAll({
                where: {
                    userId,
                    type: 'expense',
                    date: {
                        [Op.between]: [validStart, validEnd]
                    }
                },
                include: [{ model: Category, as: 'category' }],
                order: [[fn('RAND')]],
                limit: MAX_TRANSACTIONS_LIMIT
            });
        } else {
            sampleTransactions = await Transaction.findAll({
                where: {
                    userId,
                    type: 'expense',
                    date: {
                        [Op.between]: [validStart, validEnd]
                    }
                },
                include: [{ model: Category, as: 'category' }],
                limit: MAX_TRANSACTIONS_LIMIT
            });
        }

        const recurringPatterns = detectRecurringExpenses(sampleTransactions);
        const fixedExpenses = recurringPatterns.filter(p => p.frequency === 'monthly' || p.frequency === 'weekly').slice(0, MAX_RESULT_ITEMS);

        // Calculate variable expenses total using aggregation
        const variableTotal = await Transaction.sum('amount', {
            where: {
                userId,
                type: 'expense',
                date: {
                    [Op.between]: [validStart, validEnd]
                },
                categoryId: {
                    [Op.notIn]: fixedExpenses.map(f => {
                        // Get category IDs for fixed expenses
                        return sampleTransactions
                            .filter(t => t.category?.name === f.category)
                            .map(t => t.categoryId)
                            .filter(id => id);
                    }).flat()
                }
            }
        }) || 0;

        const variableCount = await Transaction.count({
            where: {
                userId,
                type: 'expense',
                date: {
                    [Op.between]: [validStart, validEnd]
                },
                categoryId: {
                    [Op.notIn]: fixedExpenses.map(f => {
                        return sampleTransactions
                            .filter(t => t.category?.name === f.category)
                            .map(t => t.categoryId)
                            .filter(id => id);
                    }).flat()
                }
            }
        }) || 0;

        res.json({
            success: true,
            data: {
                categoryBreakdown: categoryExpenses,
                monthComparisons,
                peakSpending: {
                    dayOfWeek: dayOfWeekExpenses,
                    weekly: weeklyExpenses
                },
                fixedVsVariable: {
                    fixed: {
                        total: fixedExpenses.reduce((sum, f) => sum + f.avgAmount, 0),
                        count: fixedExpenses.length,
                        items: fixedExpenses.slice(0, MAX_RESULT_ITEMS) // Limit items
                    },
                    variable: {
                        total: parseFloat(variableTotal),
                        count: variableCount
                    }
                }
            }
        });
    } catch (error) {
        logger.error('Expense patterns error:', error);
        res.status(500).json({
            success: false,
            message: 'Error analyzing expense patterns',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

/**
 * Get price intelligence analysis
 */
const getPriceIntelligence = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const userId = req.userId;

        // Validate and limit date range
        const { startDate: validStart, endDate: validEnd } = validateDateRange(startDate, endDate);

        // Limit bill items to prevent overflow
        const billItems = await BillItem.findAll({
            include: [
                {
                    model: Transaction,
                    as: 'transaction',
                    where: {
                        userId,
                        date: {
                            [Op.between]: [validStart, validEnd]
                        }
                    },
                    required: true,
                    include: [{ model: Category, as: 'category', attributes: ['name'] }]
                }
            ],
            order: [['createdAt', 'ASC']],
            limit: MAX_BILL_ITEMS_LIMIT,
            attributes: ['itemName', 'unitPrice', 'quantity', 'totalPrice', 'createdAt']
        });

        // Group by item name
        const itemHistory = {};
        billItems.forEach(bi => {
            const itemName = bi.itemName.toLowerCase().trim();
            if (!itemHistory[itemName]) {
                itemHistory[itemName] = [];
            }
            itemHistory[itemName].push({
                date: bi.transaction.date,
                unitPrice: parseFloat(bi.unitPrice),
                quantity: parseFloat(bi.quantity),
                totalPrice: parseFloat(bi.totalPrice),
                category: bi.transaction.category?.name
            });
        });

        // Analyze price changes - limit to top items
        const priceChanges = [];
        const suspiciousPrices = [];

        const itemNames = Object.keys(itemHistory);
        // Process only items with multiple purchases, limit to top items
        const itemsWithHistory = itemNames
            .filter(itemName => itemHistory[itemName].length >= 2)
            .slice(0, MAX_RESULT_ITEMS);

        itemsWithHistory.forEach(itemName => {
            const history = itemHistory[itemName].sort((a, b) => new Date(a.date) - new Date(b.date));
            if (history.length >= 2) {
                const first = history[0];
                const last = history[history.length - 1];
                const priceChange = first.unitPrice > 0 ? ((last.unitPrice - first.unitPrice) / first.unitPrice) * 100 : 0;

                priceChanges.push({
                    itemName,
                    firstPrice: first.unitPrice,
                    lastPrice: last.unitPrice,
                    change: parseFloat(priceChange.toFixed(2)),
                    changeType: priceChange > 0 ? 'increase' : 'decrease',
                    firstDate: first.date,
                    lastDate: last.date,
                    purchaseCount: history.length
                });

                // Detect suspicious prices (more than 50% increase)
                if (priceChange > 50) {
                    suspiciousPrices.push({
                        itemName,
                        currentPrice: last.unitPrice,
                        previousPrice: first.unitPrice,
                        increase: parseFloat(priceChange.toFixed(2))
                    });
                }
            }
        });

        // Sort and limit results
        priceChanges.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
        const limitedPriceChanges = priceChanges.slice(0, MAX_RESULT_ITEMS);

        // Brand comparison (items with similar names)
        const brandComparisons = findBrandComparisons(itemHistory);

        res.json({
            success: true,
            data: {
                priceChanges: limitedPriceChanges,
                suspiciousPrices: suspiciousPrices.slice(0, MAX_RESULT_ITEMS),
                brandComparisons: brandComparisons.slice(0, MAX_RESULT_ITEMS),
                // Don't return full itemHistory to reduce payload size
                itemHistoryCount: Object.keys(itemHistory).length
            }
        });
    } catch (error) {
        logger.error('Price intelligence error:', error);
        res.status(500).json({
            success: false,
            message: 'Error analyzing price intelligence',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

/**
 * Get savings insights
 */
const getSavingsInsights = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const userId = req.userId;

        const dateFilter = {};
        if (startDate) dateFilter[Op.gte] = startDate;
        if (endDate) dateFilter[Op.lte] = endDate;

        const whereClause = {
            userId,
            type: 'expense'
        };
        if (Object.keys(dateFilter).length > 0) {
            whereClause.date = dateFilter;
        }

        const transactions = await Transaction.findAll({
            where: whereClause,
            include: [
                { model: Category, as: 'category' },
                {
                    model: BillItem,
                    as: 'billItems',
                    required: false,
                    attributes: {
                        exclude: ['categoryId', 'itemDate'] // Exclude new columns if migration hasn't run
                    }
                }
            ]
        });

        // High-cost frequently purchased items
        const itemFrequency = {};
        transactions.forEach((t) => {
            if (t.billItems && Array.isArray(t.billItems) && t.billItems.length > 0) {
                t.billItems.forEach((bi) => {
                    const itemName = String(bi.itemName || '').toLowerCase().trim();
                    if (!itemFrequency[itemName]) {
                        itemFrequency[itemName] = {
                            count: 0,
                            totalSpent: 0,
                            avgPrice: 0,
                            purchases: []
                        };
                    }
                    itemFrequency[itemName].count += 1;
                    itemFrequency[itemName].totalSpent += parseFloat(bi.totalPrice || 0);
                    itemFrequency[itemName].purchases.push({
                        date: t.date,
                        price: parseFloat(bi.totalPrice || 0),
                        quantity: parseFloat(bi.quantity || 0)
                    });
                });
            }
        });

        Object.keys(itemFrequency).forEach(item => {
            const data = itemFrequency[item];
            data.avgPrice = data.totalSpent / data.count;
        });

        const highCostFrequent = Object.keys(itemFrequency)
            .map(item => ({
                itemName: item,
                ...itemFrequency[item]
            }))
            .filter(item => item.count >= 3 && item.avgPrice > 100)
            .sort((a, b) => b.totalSpent - a.totalSpent)
            .slice(0, MAX_RESULT_ITEMS); // Limit results

        // Category-wise spending for reduction opportunities
        const categorySpending = {};
        transactions.forEach(t => {
            const cat = t.category?.name || 'Unknown';
            if (!categorySpending[cat]) {
                categorySpending[cat] = { total: 0, count: 0, priority: t.category?.priority };
            }
            categorySpending[cat].total += parseFloat(t.amount);
            categorySpending[cat].count += 1;
        });

        const reductionOpportunities = Object.keys(categorySpending)
            .map(cat => ({
                category: cat,
                ...categorySpending[cat],
                avgPerTransaction: categorySpending[cat].total / categorySpending[cat].count
            }))
            .filter(cat => cat.priority && cat.priority >= 3) // Lifestyle and non-essential
            .sort((a, b) => b.total - a.total)
            .slice(0, MAX_RESULT_ITEMS); // Limit results

        // Monthly savings prediction
        const monthlyAvg = calculateMonthlyAverage(transactions);
        const potentialSavings = reductionOpportunities
            .slice(0, 5)
            .reduce((sum, cat) => sum + (cat.total * 0.1), 0); // 10% reduction potential

        res.json({
            success: true,
            data: {
                highCostFrequentItems: highCostFrequent,
                reductionOpportunities: reductionOpportunities,
                monthlySavingsPrediction: {
                    currentMonthlyAvg: monthlyAvg,
                    potentialSavings: parseFloat(potentialSavings.toFixed(2)),
                    savingsPercentage: parseFloat(((potentialSavings / monthlyAvg) * 100).toFixed(2))
                },
                recommendations: generateSavingsRecommendations(highCostFrequent, reductionOpportunities)
            }
        });
    } catch (error) {
        logger.error('Savings insights error:', error);
        res.status(500).json({
            success: false,
            message: 'Error analyzing savings insights',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

/**
 * Get automatic budget planning
 */
const getBudgetPlanning = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const userId = req.userId;

        // Validate and limit date range (max 12 months for budget planning)
        const end = endDate ? new Date(endDate) : new Date();
        const maxStart = new Date(end);
        maxStart.setMonth(maxStart.getMonth() - 12);
        const start = startDate ? new Date(startDate) : new Date(end.getFullYear(), end.getMonth() - 3, 1);
        const validStart = start < maxStart ? maxStart : start;

        // Use database aggregation for category budgets
        const categoryBudgetData = await Transaction.findAll({
            where: {
                userId,
                type: 'expense',
                date: {
                    [Op.between]: [validStart.toISOString().split('T')[0], end.toISOString().split('T')[0]]
                }
            },
            attributes: [
                [fn('SUM', literal('`Transaction`.`amount`')), 'total'],
                [fn('COUNT', literal('DISTINCT `Transaction`.`id`')), 'count'],
                [fn('MAX', literal('`Transaction`.`amount`')), 'maxAmount'],
                [fn('MIN', literal('`Transaction`.`amount`')), 'minAmount'],
                [col('category.name'), 'categoryName'],
                [col('category.priority'), 'priority']
            ],
            include: [{
                model: Category,
                as: 'category',
                attributes: []
            }],
            group: [col('category.id'), col('category.name'), col('category.priority')],
            raw: true,
            limit: MAX_RESULT_ITEMS
        });

        // Convert to object format
        const categoryBudgets = {};
        categoryBudgetData.forEach((row) => {
            const cat = row.categoryName || 'Unknown';
            categoryBudgets[cat] = {
                amounts: [], // Don't store all amounts
                total: parseFloat(row.total || 0),
                count: parseInt(row.count || 0),
                priority: row.priority,
                maxAmount: parseFloat(row.maxAmount || 0),
                minAmount: parseFloat(row.minAmount || 0)
            };
        });

        // Calculate recommended budgets
        const recommendedBudgets = Object.keys(categoryBudgets).map(cat => {
            const data = categoryBudgets[cat];
            const avg = data.count > 0 ? data.total / data.count : 0;
            // Use max/min from aggregation instead of calculating median from all amounts
            const recommended = avg * 1.1; // 10% buffer

            return {
                category: cat,
                priority: data.priority,
                currentAverage: parseFloat(avg.toFixed(2)),
                recommendedBudget: parseFloat(recommended.toFixed(2)),
                maxSpent: data.maxAmount,
                minSpent: data.minAmount
            };
        }).slice(0, MAX_RESULT_ITEMS);

        // Calculate total expected expenses
        const totalExpected = recommendedBudgets.reduce((sum, b) => sum + b.recommendedBudget, 0);

        // Get current month spending
        const currentMonth = new Date().toISOString().substring(0, 7);
        const currentMonthSpending = transactions
            .filter(t => t.date.startsWith(currentMonth))
            .reduce((sum, t) => sum + parseFloat(t.amount), 0);

        // Budget alerts
        const alerts = [];
        recommendedBudgets.forEach(budget => {
            const currentMonthCategory = transactions
                .filter(t => t.date.startsWith(currentMonth) && t.category?.name === budget.category)
                .reduce((sum, t) => sum + parseFloat(t.amount), 0);

            const percentage = (currentMonthCategory / budget.recommendedBudget) * 100;
            if (percentage >= 85) {
                alerts.push({
                    category: budget.category,
                    currentSpent: parseFloat(currentMonthCategory.toFixed(2)),
                    budget: budget.recommendedBudget,
                    percentage: parseFloat(percentage.toFixed(2)),
                    alertType: percentage >= 100 ? 'exceeded' : 'warning'
                });
            }
        });

        res.json({
            success: true,
            data: {
                recommendedBudgets: recommendedBudgets.sort((a, b) => (a.priority || 99) - (b.priority || 99)),
                totalExpectedExpenses: parseFloat(totalExpected.toFixed(2)),
                currentMonthSpending: parseFloat(currentMonthSpending.toFixed(2)),
                idealSavingTarget: parseFloat((totalExpected * 0.2).toFixed(2)), // 20% savings target
                alerts
            }
        });
    } catch (error) {
        logger.error('Budget planning error:', error);
        res.status(500).json({
            success: false,
            message: 'Error generating budget plan',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

/**
 * Get loan management insights
 */
const getLoanInsights = async (req, res) => {
    try {
        const userId = req.userId;

        const loans = await Loan.findAll({
            where: { userId },
            include: [
                {
                    model: Transaction,
                    as: 'transactions',
                    where: { transactionType: { [Op.in]: ['loan', 'repayment'] } },
                    required: false,
                    order: [['date', 'ASC']]
                }
            ],
            order: [['dateLent', 'DESC']]
        });

        // Calculate loan risk scores
        const loanRiskScores = loans.map(loan => {
            const repayments = loan.transactions?.filter(t => t.transactionType === 'repayment') || [];
            const totalRepaid = parseFloat(loan.repaidAmount);
            const totalAmount = parseFloat(loan.amount);
            const repaymentRate = totalRepaid / totalAmount;

            // Calculate delay risk
            let delayRisk = 0;
            if (loan.dueDate) {
                const dueDate = new Date(loan.dueDate);
                const today = new Date();
                if (today > dueDate && loan.status !== 'repaid') {
                    const daysOverdue = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));
                    delayRisk = Math.min(daysOverdue / 30, 1) * 100; // Max 100%
                }
            }

            // Calculate repayment frequency
            const repaymentFrequency = repayments.length > 0
                ? (new Date(loan.dateLent) - new Date(repayments[0].date)) / (1000 * 60 * 60 * 24) / repayments.length
                : null;

            // Risk score (0-100, higher = more risk)
            const riskScore = Math.min(
                (1 - repaymentRate) * 50 + // 50% weight on repayment rate
                delayRisk * 0.5 + // 50% weight on delay
                (loan.status === 'active' ? 10 : 0), // Active loans have some risk
                100
            );

            return {
                loanId: loan.id,
                borrowerName: loan.borrowerName,
                loanType: loan.loanType,
                amount: totalAmount,
                repaidAmount: totalRepaid,
                remainingAmount: totalAmount - totalRepaid,
                status: loan.status,
                riskScore: parseFloat(riskScore.toFixed(2)),
                delayRisk: parseFloat(delayRisk.toFixed(2)),
                repaymentRate: parseFloat((repaymentRate * 100).toFixed(2)),
                repaymentFrequency: repaymentFrequency ? parseFloat(repaymentFrequency.toFixed(1)) : null,
                dueDate: loan.dueDate
            };
        });

        // Loan summary
        const lentLoans = loans.filter(l => l.loanType === 'lent');
        const borrowedLoans = loans.filter(l => l.loanType === 'borrowed');

        const totalLent = lentLoans.reduce((sum, l) => sum + parseFloat(l.amount), 0);
        const totalBorrowed = borrowedLoans.reduce((sum, l) => sum + parseFloat(l.amount), 0);
        const totalLentRepaid = lentLoans.reduce((sum, l) => sum + parseFloat(l.repaidAmount), 0);
        const totalBorrowedRepaid = borrowedLoans.reduce((sum, l) => sum + parseFloat(l.repaidAmount), 0);

        // Expected repayments this month
        const currentMonth = new Date().toISOString().substring(0, 7);
        const expectedRepayments = loans
            .filter(l => l.status !== 'repaid' && l.dueDate && l.dueDate.startsWith(currentMonth))
            .map(l => ({
                loanId: l.id,
                borrowerName: l.borrowerName,
                loanType: l.loanType,
                expectedAmount: parseFloat(l.amount) - parseFloat(l.repaidAmount),
                dueDate: l.dueDate
            }));

        // Repayment prediction
        const repaymentPredictions = loanRiskScores.map(loan => {
            if (loan.status === 'repaid') {
                return { ...loan, predictedRepaymentDate: null, probability: 100 };
            }

            // Simple prediction based on past behavior
            const avgRepaymentDays = loan.repaymentFrequency || 30;
            const predictedDate = new Date();
            predictedDate.setDate(predictedDate.getDate() + avgRepaymentDays);

            // Probability based on risk score
            const probability = Math.max(0, 100 - loan.riskScore);

            return {
                ...loan,
                predictedRepaymentDate: predictedDate.toISOString().split('T')[0],
                probability: parseFloat(probability.toFixed(2))
            };
        });

        res.json({
            success: true,
            data: {
                loanRiskScores: loanRiskScores.sort((a, b) => b.riskScore - a.riskScore),
                summary: {
                    totalLent: parseFloat(totalLent.toFixed(2)),
                    totalBorrowed: parseFloat(totalBorrowed.toFixed(2)),
                    totalLentRepaid: parseFloat(totalLentRepaid.toFixed(2)),
                    totalBorrowedRepaid: parseFloat(totalBorrowedRepaid.toFixed(2)),
                    netPosition: parseFloat((totalLent - totalLentRepaid - (totalBorrowed - totalBorrowedRepaid)).toFixed(2)),
                    activeLoans: loans.filter(l => l.status === 'active').length,
                    closedLoans: loans.filter(l => l.status === 'repaid').length
                },
                expectedRepaymentsThisMonth: expectedRepayments,
                repaymentPredictions
            }
        });
    } catch (error) {
        logger.error('Loan insights error:', error);
        res.status(500).json({
            success: false,
            message: 'Error analyzing loan insights',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

/**
 * Get cash flow analysis
 */
const getCashFlowAnalysis = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const userId = req.userId;

        // Validate and limit date range
        const { startDate: validStart, endDate: validEnd } = validateDateRange(startDate, endDate);

        // Use database aggregation for monthly cash flow
        const monthlyIncome = await Transaction.findAll({
            where: {
                userId,
                type: 'income',
                date: {
                    [Op.between]: [validStart, validEnd]
                }
            },
            attributes: [
                [fn('DATE_FORMAT', col('date'), '%Y-%m'), 'month'],
                [fn('SUM', col('amount')), 'total']
            ],
            group: [literal('DATE_FORMAT(date, "%Y-%m")')],
            order: [[literal('DATE_FORMAT(date, "%Y-%m")'), 'ASC']],
            raw: true,
            limit: 24 // Max 24 months
        });

        const monthlyExpense = await Transaction.findAll({
            where: {
                userId,
                type: 'expense',
                transactionType: { [Op.ne]: 'loan' },
                date: {
                    [Op.between]: [validStart, validEnd]
                }
            },
            attributes: [
                [fn('DATE_FORMAT', col('date'), '%Y-%m'), 'month'],
                [fn('SUM', col('amount')), 'total']
            ],
            group: [literal('DATE_FORMAT(date, "%Y-%m")')],
            order: [[literal('DATE_FORMAT(date, "%Y-%m")'), 'ASC']],
            raw: true,
            limit: 24
        });

        const monthlyLoan = await Transaction.findAll({
            where: {
                userId,
                transactionType: 'loan',
                date: {
                    [Op.between]: [validStart, validEnd]
                }
            },
            attributes: [
                [fn('DATE_FORMAT', col('date'), '%Y-%m'), 'month'],
                [fn('SUM', col('amount')), 'total']
            ],
            group: [literal('DATE_FORMAT(date, "%Y-%m")')],
            order: [[literal('DATE_FORMAT(date, "%Y-%m")'), 'ASC']],
            raw: true,
            limit: 24
        });

        const monthlyRepayment = await Transaction.findAll({
            where: {
                userId,
                transactionType: 'repayment',
                date: {
                    [Op.between]: [validStart, validEnd]
                }
            },
            attributes: [
                [fn('DATE_FORMAT', col('date'), '%Y-%m'), 'month'],
                [fn('SUM', col('amount')), 'total']
            ],
            group: [literal('DATE_FORMAT(date, "%Y-%m")')],
            order: [[literal('DATE_FORMAT(date, "%Y-%m")'), 'ASC']],
            raw: true,
            limit: 24
        });

        // Combine monthly data
        const monthlyCashFlow = {};
        const allMonths = new Set();

        monthlyIncome.forEach(row => {
            allMonths.add(row.month);
            if (!monthlyCashFlow[row.month]) {
                monthlyCashFlow[row.month] = { income: 0, expense: 0, loan: 0, repayment: 0 };
            }
            monthlyCashFlow[row.month].income = parseFloat(row.total || 0);
        });

        monthlyExpense.forEach(row => {
            allMonths.add(row.month);
            if (!monthlyCashFlow[row.month]) {
                monthlyCashFlow[row.month] = { income: 0, expense: 0, loan: 0, repayment: 0 };
            }
            monthlyCashFlow[row.month].expense = parseFloat(row.total || 0);
        });

        monthlyLoan.forEach(row => {
            allMonths.add(row.month);
            if (!monthlyCashFlow[row.month]) {
                monthlyCashFlow[row.month] = { income: 0, expense: 0, loan: 0, repayment: 0 };
            }
            monthlyCashFlow[row.month].loan = parseFloat(row.total || 0);
        });

        monthlyRepayment.forEach(row => {
            allMonths.add(row.month);
            if (!monthlyCashFlow[row.month]) {
                monthlyCashFlow[row.month] = { income: 0, expense: 0, loan: 0, repayment: 0 };
            }
            monthlyCashFlow[row.month].repayment = parseFloat(row.total || 0);
        });

        // Calculate net cash flow per month
        const cashFlowSummary = Array.from(allMonths).sort().map(month => {
            const data = monthlyCashFlow[month] || { income: 0, expense: 0, loan: 0, repayment: 0 };
            const netCashFlow = data.income - data.expense - data.loan + data.repayment;
            return {
                month,
                ...data,
                netCashFlow: parseFloat(netCashFlow.toFixed(2)),
                savings: parseFloat((netCashFlow * 0.2).toFixed(2)) // 20% savings assumption
            };
        }).slice(0, 24); // Limit to 24 months

        // Forecast next month - use last 3 months if available, otherwise use all available
        const monthsForForecast = cashFlowSummary.length >= 3 ? cashFlowSummary.slice(-3) : cashFlowSummary;
        const monthCount = monthsForForecast.length || 1;
        const avgExpense = monthsForForecast.reduce((sum, m) => sum + m.expense, 0) / monthCount;
        const avgIncome = monthsForForecast.reduce((sum, m) => sum + m.income, 0) / monthCount;
        const avgLoan = monthsForForecast.reduce((sum, m) => sum + m.loan, 0) / monthCount;
        const avgRepayment = monthsForForecast.reduce((sum, m) => sum + m.repayment, 0) / monthCount;

        // Expected loan repayments next month - use database query
        const nextMonth = new Date();
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        const nextMonthStr = nextMonth.toISOString().substring(0, 7);
        const expectedLoanRepayments = await Loan.sum('amount', {
            where: {
                userId,
                status: { [Op.ne]: 'repaid' },
                dueDate: {
                    [Op.like]: `${nextMonthStr}%`
                }
            }
        }) || 0;

        // Subtract already repaid amounts
        const loansForNextMonth = await Loan.findAll({
            where: {
                userId,
                status: { [Op.ne]: 'repaid' },
                dueDate: {
                    [Op.like]: `${nextMonthStr}%`
                }
            },
            attributes: ['repaidAmount'],
            limit: 100
        });

        const totalRepaid = loansForNextMonth.reduce((sum, l) => sum + parseFloat(l.repaidAmount || 0), 0);
        const netExpectedRepayments = Math.max(0, parseFloat(expectedLoanRepayments) - totalRepaid);

        const forecast = {
            estimatedExpenses: parseFloat(avgExpense.toFixed(2)),
            estimatedIncome: parseFloat(avgIncome.toFixed(2)),
            estimatedLoanRepayments: parseFloat((netExpectedRepayments + avgRepayment).toFixed(2)),
            estimatedNetCashFlow: parseFloat((avgIncome - avgExpense - avgLoan + netExpectedRepayments + avgRepayment).toFixed(2))
        };

        res.json({
            success: true,
            data: {
                monthlyCashFlow: cashFlowSummary,
                forecast,
                flowAnalysis: {
                    expenseToLoanRatio: parseFloat(((avgLoan / avgExpense) * 100).toFixed(2)),
                    savingsRate: parseFloat(((forecast.estimatedNetCashFlow / forecast.estimatedIncome) * 100).toFixed(2))
                }
            }
        });
    } catch (error) {
        logger.error('Cash flow analysis error:', error);
        res.status(500).json({
            success: false,
            message: 'Error analyzing cash flow',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

/**
 * Get fraud detection analysis
 */
const getFraudDetection = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const userId = req.userId;

        const dateFilter = {};
        if (startDate) dateFilter[Op.gte] = startDate;
        if (endDate) dateFilter[Op.lte] = endDate;

        const transactions = await Transaction.findAll({
            where: {
                userId,
                ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
            },
            include: [
                { model: Category, as: 'category' },
                {
                    model: BillItem,
                    as: 'billItems',
                    required: false,
                    attributes: {
                        exclude: ['categoryId', 'itemDate'] // Exclude new columns if migration hasn't run
                    }
                }
            ],
            order: [['date', 'DESC']]
        });

        const billItems = await BillItem.findAll({
            include: [
                {
                    model: Transaction,
                    as: 'transaction',
                    where: {
                        userId,
                        ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
                    },
                    required: true
                }
            ],
        });

        // Detect duplicate bills
        const duplicateBills = detectDuplicateBills(transactions);

        // Detect suspicious price changes
        const suspiciousPrices = detectSuspiciousPrices(billItems);

        // Detect wrong quantities
        const wrongQuantities = detectWrongQuantities(billItems);

        // Detect sudden spikes
        const spendingSpikes = detectSpendingSpikes(transactions);

        res.json({
            success: true,
            data: {
                duplicateBills,
                suspiciousPrices,
                wrongQuantities,
                spendingSpikes,
                totalAlerts: duplicateBills.length + suspiciousPrices.length + wrongQuantities.length + spendingSpikes.length
            }
        });
    } catch (error) {
        logger.error('Fraud detection error:', error);
        res.status(500).json({
            success: false,
            message: 'Error detecting fraud',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

/**
 * Get subscription and recurring payment detection
 */
const getSubscriptions = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const userId = req.userId;

        const dateFilter = {};
        if (startDate) dateFilter[Op.gte] = startDate;
        if (endDate) dateFilter[Op.lte] = endDate;

        const transactions = await Transaction.findAll({
            where: {
                userId,
                type: 'expense',
                ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
            },
            include: [{ model: Category, as: 'category' }],
            order: [['date', 'ASC']]
        });

        const recurringPayments = detectRecurringExpenses(transactions);

        // Calculate next bill estimates
        const subscriptions = recurringPayments.map(payment => {
            const lastTransaction = transactions
                .filter(t => t.category?.name === payment.category)
                .sort((a, b) => new Date(b.date) - new Date(a.date))[0];

            const nextDate = new Date(lastTransaction.date);
            if (payment.frequency === 'monthly') {
                nextDate.setMonth(nextDate.getMonth() + 1);
            } else if (payment.frequency === 'weekly') {
                nextDate.setDate(nextDate.getDate() + 7);
            } else if (payment.frequency === 'yearly') {
                nextDate.setFullYear(nextDate.getFullYear() + 1);
            }

            // Check for missed payments
            const today = new Date();
            const daysSinceLast = Math.floor((today - new Date(lastTransaction.date)) / (1000 * 60 * 60 * 24));
            const expectedDays = payment.frequency === 'monthly' ? 30 : payment.frequency === 'weekly' ? 7 : 365;
            const isMissed = daysSinceLast > expectedDays * 1.5; // 50% tolerance

            return {
                category: payment.category,
                frequency: payment.frequency,
                averageAmount: payment.avgAmount,
                lastPaymentDate: lastTransaction.date,
                lastPaymentAmount: parseFloat(lastTransaction.amount),
                nextExpectedDate: nextDate.toISOString().split('T')[0],
                nextExpectedAmount: payment.avgAmount,
                isMissed,
                daysSinceLastPayment: daysSinceLast
            };
        });

        res.json({
            success: true,
            data: {
                subscriptions,
                totalRecurringAmount: subscriptions.reduce((sum, s) => sum + s.averageAmount, 0)
            }
        });
    } catch (error) {
        logger.error('Subscriptions detection error:', error);
        res.status(500).json({
            success: false,
            message: 'Error detecting subscriptions',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

/**
 * Get lifestyle insights
 */
const getLifestyleInsights = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const userId = req.userId;

        const dateFilter = {};
        if (startDate) dateFilter[Op.gte] = startDate;
        if (endDate) dateFilter[Op.lte] = endDate;

        const transactions = await Transaction.findAll({
            where: {
                userId,
                type: 'expense',
                ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
            },
            include: [{ model: Category, as: 'category' }]
        });

        // Eating out frequency
        const eatingOutCategories = ['Restaurants / Eating Out', 'Food & Beverages'];
        const eatingOutTransactions = transactions.filter(t =>
            eatingOutCategories.some(cat => t.category?.name?.includes(cat))
        );
        const eatingOutFrequency = eatingOutTransactions.length;
        const eatingOutTotal = eatingOutTransactions.reduce((sum, t) => sum + parseFloat(t.amount), 0);

        // Travel frequency
        const travelCategories = ['Travel', 'Movies / Events / Trips', 'Transportation'];
        const travelTransactions = transactions.filter(t =>
            travelCategories.some(cat => t.category?.name?.includes(cat))
        );
        const travelFrequency = travelTransactions.length;
        const travelTotal = travelTransactions.reduce((sum, t) => sum + parseFloat(t.amount), 0);

        // Essential vs non-essential
        const essentialTransactions = transactions.filter(t =>
            t.category?.priority && t.category.priority <= 2
        );
        const nonEssentialTransactions = transactions.filter(t =>
            t.category?.priority && t.category.priority >= 3
        );

        const essentialTotal = essentialTransactions.reduce((sum, t) => sum + parseFloat(t.amount), 0);
        const nonEssentialTotal = nonEssentialTransactions.reduce((sum, t) => sum + parseFloat(t.amount), 0);
        const totalExpenses = essentialTotal + nonEssentialTotal;
        const essentialRatio = totalExpenses > 0 ? (essentialTotal / totalExpenses) * 100 : 0;
        const nonEssentialRatio = totalExpenses > 0 ? (nonEssentialTotal / totalExpenses) * 100 : 0;

        // Health / gym / spa
        const healthCategories = ['Healthcare / Medicine', 'Recreation / Gym'];
        const healthTransactions = transactions.filter(t =>
            healthCategories.some(cat => t.category?.name?.includes(cat))
        );
        const healthTotal = healthTransactions.reduce((sum, t) => sum + parseFloat(t.amount), 0);

        // Home cooking vs outside food (approximation)
        const foodTransactions = transactions.filter(t =>
            t.category?.name?.includes('Food') || t.category?.name?.includes('Restaurant')
        );
        const homeCookingEstimate = foodTransactions.length * 0.3; // Rough estimate
        const outsideFoodEstimate = foodTransactions.length * 0.7;

        res.json({
            success: true,
            data: {
                eatingOut: {
                    frequency: eatingOutFrequency,
                    totalSpent: parseFloat(eatingOutTotal.toFixed(2)),
                    averagePerTransaction: parseFloat((eatingOutTotal / eatingOutFrequency || 0).toFixed(2))
                },
                travel: {
                    frequency: travelFrequency,
                    totalSpent: parseFloat(travelTotal.toFixed(2)),
                    averagePerTransaction: parseFloat((travelTotal / travelFrequency || 0).toFixed(2))
                },
                essentialVsNonEssential: {
                    essential: {
                        total: parseFloat(essentialTotal.toFixed(2)),
                        percentage: parseFloat(essentialRatio.toFixed(2)),
                        count: essentialTransactions.length
                    },
                    nonEssential: {
                        total: parseFloat(nonEssentialTotal.toFixed(2)),
                        percentage: parseFloat(nonEssentialRatio.toFixed(2)),
                        count: nonEssentialTransactions.length
                    }
                },
                health: {
                    totalSpent: parseFloat(healthTotal.toFixed(2)),
                    frequency: healthTransactions.length
                },
                foodHabits: {
                    homeCookingEstimate: Math.round(homeCookingEstimate),
                    outsideFoodEstimate: Math.round(outsideFoodEstimate),
                    homeCookingRatio: parseFloat(((homeCookingEstimate / (homeCookingEstimate + outsideFoodEstimate)) * 100).toFixed(2))
                }
            }
        });
    } catch (error) {
        logger.error('Lifestyle insights error:', error);
        res.status(500).json({
            success: false,
            message: 'Error analyzing lifestyle insights',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

/**
 * Get full AI-generated report
 */
const getFullReport = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const userId = req.userId;

        // Get all analyses
        const [expensePatterns, priceIntelligence, savingsInsights, budgetPlanning, loanInsights, cashFlow, fraudDetection, subscriptions, lifestyle] = await Promise.all([
            getExpensePatternsData(userId, startDate, endDate),
            getPriceIntelligenceData(userId, startDate, endDate),
            getSavingsInsightsData(userId, startDate, endDate),
            getBudgetPlanningData(userId, startDate, endDate),
            getLoanInsightsData(userId),
            getCashFlowData(userId, startDate, endDate),
            getFraudDetectionData(userId, startDate, endDate),
            getSubscriptionsData(userId, startDate, endDate),
            getLifestyleData(userId, startDate, endDate)
        ]);

        // Get top 10 expenses
        const transactions = await Transaction.findAll({
            where: {
                userId,
                type: 'expense',
                ...(startDate || endDate ? {
                    date: {
                        ...(startDate && { [Op.gte]: startDate }),
                        ...(endDate && { [Op.lte]: endDate })
                    }
                } : {})
            },
            include: [{ model: Category, as: 'category' }],
            order: [['amount', 'DESC']],
            limit: 10
        });

        const topExpenses = transactions.map(t => ({
            amount: parseFloat(t.amount),
            category: t.category?.name,
            date: t.date,
            remark: t.remark
        }));

        // Income vs expenses
        const allTransactions = await Transaction.findAll({
            where: {
                userId,
                ...(startDate || endDate ? {
                    date: {
                        ...(startDate && { [Op.gte]: startDate }),
                        ...(endDate && { [Op.lte]: endDate })
                    }
                } : {})
            },
            include: [{ model: Category, as: 'category' }]
        });

        const totalIncome = allTransactions
            .filter(t => t.type === 'income')
            .reduce((sum, t) => sum + parseFloat(t.amount), 0);
        const totalExpense = allTransactions
            .filter(t => t.type === 'expense')
            .reduce((sum, t) => sum + parseFloat(t.amount), 0);

        res.json({
            success: true,
            data: {
                reportDate: new Date().toISOString(),
                summary: {
                    totalIncome: parseFloat(totalIncome.toFixed(2)),
                    totalExpense: parseFloat(totalExpense.toFixed(2)),
                    netBalance: parseFloat((totalIncome - totalExpense).toFixed(2)),
                    savingsRate: parseFloat(((totalIncome > 0 ? (totalIncome - totalExpense) / totalIncome : 0) * 100).toFixed(2))
                },
                topExpenses,
                expensePatterns,
                priceIntelligence,
                savingsInsights,
                budgetPlanning,
                loanInsights,
                cashFlow,
                fraudDetection,
                subscriptions,
                lifestyle,
                charts: {
                    categoryBreakdown: expensePatterns.categoryBreakdown,
                    monthlyTrend: cashFlow.monthlyCashFlow,
                    cashFlowChart: cashFlow.monthlyCashFlow.map(m => ({
                        month: m.month,
                        income: m.income,
                        expense: m.expense,
                        net: m.netCashFlow
                    }))
                },
                alerts: [
                    ...budgetPlanning.alerts,
                    ...fraudDetection.duplicateBills.map(b => ({ type: 'duplicate_bill', ...b })),
                    ...fraudDetection.spendingSpikes.map(s => ({ type: 'spending_spike', ...s })),
                    ...subscriptions.subscriptions.filter(s => s.isMissed).map(s => ({ type: 'missed_payment', ...s }))
                ]
            }
        });
    } catch (error) {
        logger.error('Full report error:', error);
        res.status(500).json({
            success: false,
            message: 'Error generating full report',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// Helper functions
function getWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function detectRecurringExpenses(transactions) {
    const categoryFrequency = {};
    transactions.forEach(t => {
        const cat = t.category?.name;
        if (!cat) return;
        if (!categoryFrequency[cat]) {
            categoryFrequency[cat] = { amounts: [], dates: [] };
        }
        categoryFrequency[cat].amounts.push(parseFloat(t.amount));
        categoryFrequency[cat].dates.push(new Date(t.date));
    });

    const recurring = [];
    Object.keys(categoryFrequency).forEach(cat => {
        const data = categoryFrequency[cat];
        if (data.dates.length < 2) return;

        // Calculate average days between transactions
        const sortedDates = data.dates.sort((a, b) => a - b);
        const intervals = [];
        for (let i = 1; i < sortedDates.length; i++) {
            intervals.push((sortedDates[i] - sortedDates[i - 1]) / (1000 * 60 * 60 * 24));
        }
        const avgInterval = intervals.reduce((sum, i) => sum + i, 0) / intervals.length;

        let frequency = null;
        if (avgInterval >= 25 && avgInterval <= 35) frequency = 'monthly';
        else if (avgInterval >= 6 && avgInterval <= 8) frequency = 'weekly';
        else if (avgInterval >= 360 && avgInterval <= 370) frequency = 'yearly';

        if (frequency) {
            recurring.push({
                category: cat,
                frequency,
                avgAmount: data.amounts.reduce((sum, a) => sum + a, 0) / data.amounts.length,
                count: data.amounts.length
            });
        }
    });

    return recurring;
}

function findBrandComparisons(itemHistory) {
    // Simple brand comparison - group similar item names
    const comparisons = [];
    const itemNames = Object.keys(itemHistory);

    for (let i = 0; i < itemNames.length; i++) {
        for (let j = i + 1; j < itemNames.length; j++) {
            const name1 = itemNames[i];
            const name2 = itemNames[j];

            // Check if items are similar (simple check)
            if (areSimilarItems(name1, name2)) {
                const avg1 = itemHistory[name1].reduce((sum, h) => sum + h.unitPrice, 0) / itemHistory[name1].length;
                const avg2 = itemHistory[name2].reduce((sum, h) => sum + h.unitPrice, 0) / itemHistory[name2].length;

                comparisons.push({
                    item1: name1,
                    item2: name2,
                    avgPrice1: parseFloat(avg1.toFixed(2)),
                    avgPrice2: parseFloat(avg2.toFixed(2)),
                    cheaper: avg1 < avg2 ? name1 : name2,
                    priceDifference: parseFloat(Math.abs(avg1 - avg2).toFixed(2))
                });
            }
        }
    }

    return comparisons;
}

function areSimilarItems(name1, name2) {
    // Simple similarity check - in production, use better NLP
    const words1 = name1.toLowerCase().split(/\s+/);
    const words2 = name2.toLowerCase().split(/\s+/);
    const commonWords = words1.filter(w => words2.includes(w) && w.length > 3);
    return commonWords.length >= 2;
}

function generateSavingsRecommendations(highCostFrequent, reductionOpportunities) {
    const recommendations = [];

    if (highCostFrequent.length > 0) {
        recommendations.push({
            type: 'high_cost_item',
            message: `Consider buying ${highCostFrequent[0].itemName} in bulk or finding cheaper alternatives`,
            potentialSavings: parseFloat((highCostFrequent[0].totalSpent * 0.1).toFixed(2))
        });
    }

    if (reductionOpportunities.length > 0) {
        recommendations.push({
            type: 'category_reduction',
            message: `Reduce spending in ${reductionOpportunities[0].category} category`,
            potentialSavings: parseFloat((reductionOpportunities[0].total * 0.15).toFixed(2))
        });
    }

    return recommendations;
}

function calculateMonthlyAverage(transactions) {
    const monthlyTotals = {};
    transactions.forEach(t => {
        const month = t.date.substring(0, 7);
        monthlyTotals[month] = (monthlyTotals[month] || 0) + parseFloat(t.amount);
    });

    const totals = Object.values(monthlyTotals);
    return totals.length > 0 ? totals.reduce((sum, t) => sum + t, 0) / totals.length : 0;
}

function calculateMedian(numbers) {
    const sorted = [...numbers].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function detectDuplicateBills(transactions) {
    const duplicates = [];
    const seen = new Map();

    transactions.forEach(t => {
        const key = `${t.date}-${parseFloat(t.amount).toFixed(2)}-${t.category?.name}`;
        if (seen.has(key)) {
            duplicates.push({
                transaction1: seen.get(key),
                transaction2: { id: t.id, date: t.date, amount: parseFloat(t.amount), category: t.category?.name },
                similarity: 'high'
            });
        } else {
            seen.set(key, { id: t.id, date: t.date, amount: parseFloat(t.amount), category: t.category?.name });
        }
    });

    return duplicates;
}

function detectSuspiciousPrices(billItems) {
    const itemPrices = {};
    billItems.forEach(bi => {
        const itemName = bi.itemName.toLowerCase().trim();
        if (!itemPrices[itemName]) {
            itemPrices[itemName] = [];
        }
        itemPrices[itemName].push(parseFloat(bi.unitPrice));
    });

    const suspicious = [];
    Object.keys(itemPrices).forEach(item => {
        const prices = itemPrices[item];
        if (prices.length >= 2) {
            const avg = prices.reduce((sum, p) => sum + p, 0) / prices.length;
            const max = Math.max(...prices);
            if (max > avg * 1.5) { // 50% higher than average
                suspicious.push({
                    itemName: item,
                    suspiciousPrice: max,
                    averagePrice: parseFloat(avg.toFixed(2)),
                    increase: parseFloat(((max - avg) / avg * 100).toFixed(2))
                });
            }
        }
    });

    return suspicious;
}

function detectWrongQuantities(billItems) {
    const wrongQuantities = [];

    billItems.forEach(bi => {
        const calculatedTotal = parseFloat(bi.unitPrice) * parseFloat(bi.quantity);
        const actualTotal = parseFloat(bi.totalPrice);
        const difference = Math.abs(calculatedTotal - actualTotal);

        if (difference > 0.01) { // More than 1 cent difference
            wrongQuantities.push({
                itemName: bi.itemName,
                expectedTotal: parseFloat(calculatedTotal.toFixed(2)),
                actualTotal: parseFloat(actualTotal.toFixed(2)),
                difference: parseFloat(difference.toFixed(2))
            });
        }
    });

    return wrongQuantities;
}

function detectSpendingSpikes(transactions) {
    const dailySpending = {};
    transactions.filter(t => t.type === 'expense').forEach(t => {
        dailySpending[t.date] = (dailySpending[t.date] || 0) + parseFloat(t.amount);
    });

    const dailyAmounts = Object.values(dailySpending);
    const avgDaily = dailyAmounts.reduce((sum, a) => sum + a, 0) / dailyAmounts.length;
    const stdDev = Math.sqrt(
        dailyAmounts.reduce((sum, a) => sum + Math.pow(a - avgDaily, 2), 0) / dailyAmounts.length
    );

    const spikes = [];
    Object.keys(dailySpending).forEach(date => {
        const amount = dailySpending[date];
        if (amount > avgDaily + (2 * stdDev)) { // More than 2 standard deviations
            spikes.push({
                date,
                amount: parseFloat(amount.toFixed(2)),
                averageDaily: parseFloat(avgDaily.toFixed(2)),
                increase: parseFloat(((amount - avgDaily) / avgDaily * 100).toFixed(2))
            });
        }
    });

    return spikes;
}

// Data fetching helper functions for full report
async function getExpensePatternsData(userId, startDate, endDate) {
    const dateFilter = {};
    if (startDate) dateFilter[Op.gte] = startDate;
    if (endDate) dateFilter[Op.lte] = endDate;

    const transactions = await Transaction.findAll({
        where: {
            userId,
            type: 'expense',
            ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
        },
        include: [{ model: Category, as: 'category' }],
        order: [['date', 'ASC']]
    });

    const categoryExpenses = {};
    transactions.forEach(t => {
        const catName = t.category?.name || 'Unknown';
        if (!categoryExpenses[catName]) {
            categoryExpenses[catName] = { total: 0, count: 0 };
        }
        categoryExpenses[catName].total += parseFloat(t.amount);
        categoryExpenses[catName].count += 1;
    });

    const monthlyExpenses = {};
    transactions.forEach(t => {
        const month = t.date.substring(0, 7);
        monthlyExpenses[month] = (monthlyExpenses[month] || 0) + parseFloat(t.amount);
    });

    const months = Object.keys(monthlyExpenses).sort();
    const monthComparisons = [];
    for (let i = 1; i < months.length; i++) {
        const current = monthlyExpenses[months[i]];
        const previous = monthlyExpenses[months[i - 1]];
        const change = ((current - previous) / previous) * 100;
        monthComparisons.push({
            month: months[i],
            amount: current,
            previousAmount: previous,
            change: parseFloat(change.toFixed(2)),
            changeType: change > 0 ? 'increase' : 'decrease'
        });
    }

    return { categoryBreakdown: categoryExpenses, monthComparisons };
}

async function getPriceIntelligenceData(userId, startDate, endDate) {
    const dateFilter = {};
    if (startDate) dateFilter[Op.gte] = startDate;
    if (endDate) dateFilter[Op.lte] = endDate;

    const billItems = await BillItem.findAll({
        include: [
            {
                model: Transaction,
                as: 'transaction',
                where: {
                    userId,
                    ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
                },
                required: true
            }
        ],
        order: [['createdAt', 'ASC']],
        attributes: {
            exclude: ['categoryId', 'itemDate'] // Exclude new columns if migration hasn't run
        }
    });

    const itemHistory = {};
    billItems.forEach(bi => {
        const itemName = bi.itemName.toLowerCase().trim();
        if (!itemHistory[itemName]) {
            itemHistory[itemName] = [];
        }
        itemHistory[itemName].push({
            date: bi.transaction.date,
            unitPrice: parseFloat(bi.unitPrice)
        });
    });

    const priceChanges = [];
    const suspiciousPrices = [];

    Object.keys(itemHistory).forEach(itemName => {
        const history = itemHistory[itemName].sort((a, b) => new Date(a.date) - new Date(b.date));
        if (history.length >= 2) {
            const first = history[0];
            const last = history[history.length - 1];
            const priceChange = ((last.unitPrice - first.unitPrice) / first.unitPrice) * 100;

            priceChanges.push({
                itemName,
                firstPrice: first.unitPrice,
                lastPrice: last.unitPrice,
                change: parseFloat(priceChange.toFixed(2))
            });

            if (priceChange > 50) {
                suspiciousPrices.push({
                    itemName,
                    currentPrice: last.unitPrice,
                    previousPrice: first.unitPrice,
                    increase: parseFloat(priceChange.toFixed(2))
                });
            }
        }
    });

    return { priceChanges, suspiciousPrices };
}

async function getSavingsInsightsData(userId, startDate, endDate) {
    const dateFilter = {};
    if (startDate) dateFilter[Op.gte] = startDate;
    if (endDate) dateFilter[Op.lte] = endDate;

    const transactions = await Transaction.findAll({
        where: {
            userId,
            type: 'expense',
            ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
        },
        include: [
            { model: Category, as: 'category' },
            { model: BillItem, as: 'billItems', required: false }
        ]
    });

    const itemFrequency = {};
    transactions.forEach(t => {
        if (t.billItems && t.billItems.length > 0) {
            t.billItems.forEach(bi => {
                const itemName = bi.itemName.toLowerCase().trim();
                if (!itemFrequency[itemName]) {
                    itemFrequency[itemName] = { count: 0, totalSpent: 0 };
                }
                itemFrequency[itemName].count += 1;
                itemFrequency[itemName].totalSpent += parseFloat(bi.totalPrice);
            });
        }
    });

    const highCostFrequent = Object.keys(itemFrequency)
        .map(item => ({
            itemName: item,
            ...itemFrequency[item],
            avgPrice: itemFrequency[item].totalSpent / itemFrequency[item].count
        }))
        .filter(item => item.count >= 3 && item.avgPrice > 100)
        .slice(0, 5);

    return {
        recommendations: highCostFrequent.map(item => ({
            type: 'high_cost_item',
            message: `Consider alternatives for ${item.itemName}`,
            potentialSavings: parseFloat((item.totalSpent * 0.1).toFixed(2))
        }))
    };
}

async function getBudgetPlanningData(userId, startDate, endDate) {
    const end = endDate ? new Date(endDate) : new Date();
    const start = startDate ? new Date(startDate) : new Date(end.getFullYear(), end.getMonth() - 3, 1);

    const transactions = await Transaction.findAll({
        where: {
            userId,
            type: 'expense',
            date: {
                [Op.between]: [start.toISOString().split('T')[0], end.toISOString().split('T')[0]]
            }
        },
        include: [{ model: Category, as: 'category' }]
    });

    const categoryBudgets = {};
    transactions.forEach(t => {
        const cat = t.category?.name || 'Unknown';
        if (!categoryBudgets[cat]) {
            categoryBudgets[cat] = { amounts: [], total: 0, count: 0 };
        }
        categoryBudgets[cat].amounts.push(parseFloat(t.amount));
        categoryBudgets[cat].total += parseFloat(t.amount);
        categoryBudgets[cat].count += 1;
    });

    const recommendedBudgets = Object.keys(categoryBudgets).map(cat => {
        const data = categoryBudgets[cat];
        const avg = data.total / data.count;
        const recommended = avg * 1.1;
        return {
            category: cat,
            recommendedBudget: parseFloat(recommended.toFixed(2))
        };
    });

    const currentMonth = new Date().toISOString().substring(0, 7);
    const alerts = [];
    recommendedBudgets.forEach(budget => {
        const currentMonthCategory = transactions
            .filter(t => t.date.startsWith(currentMonth) && t.category?.name === budget.category)
            .reduce((sum, t) => sum + parseFloat(t.amount), 0);

        const percentage = (currentMonthCategory / budget.recommendedBudget) * 100;
        if (percentage >= 85) {
            alerts.push({
                category: budget.category,
                currentSpent: parseFloat(currentMonthCategory.toFixed(2)),
                budget: budget.recommendedBudget,
                percentage: parseFloat(percentage.toFixed(2)),
                alertType: percentage >= 100 ? 'exceeded' : 'warning'
            });
        }
    });

    return { recommendedBudgets, alerts };
}

async function getLoanInsightsData(userId) {
    const loans = await Loan.findAll({
        where: { userId },
        include: [
            {
                model: Transaction,
                as: 'transactions',
                where: { transactionType: { [Op.in]: ['loan', 'repayment'] } },
                required: false
            }
        ]
    });

    const loanRiskScores = loans.map(loan => {
        const totalRepaid = parseFloat(loan.repaidAmount);
        const totalAmount = parseFloat(loan.amount);
        const repaymentRate = totalRepaid / totalAmount;
        const riskScore = Math.min((1 - repaymentRate) * 50 + (loan.status === 'active' ? 10 : 0), 100);

        return {
            loanId: loan.id,
            borrowerName: loan.borrowerName,
            loanType: loan.loanType,
            amount: totalAmount,
            repaidAmount: totalRepaid,
            remainingAmount: totalAmount - totalRepaid,
            status: loan.status,
            riskScore: parseFloat(riskScore.toFixed(2)),
            repaymentRate: parseFloat((repaymentRate * 100).toFixed(2))
        };
    });

    const lentLoans = loans.filter(l => l.loanType === 'lent');
    const borrowedLoans = loans.filter(l => l.loanType === 'borrowed');

    const totalLent = lentLoans.reduce((sum, l) => sum + parseFloat(l.amount), 0);
    const totalBorrowed = borrowedLoans.reduce((sum, l) => sum + parseFloat(l.amount), 0);
    const totalLentRepaid = lentLoans.reduce((sum, l) => sum + parseFloat(l.repaidAmount), 0);
    const totalBorrowedRepaid = borrowedLoans.reduce((sum, l) => sum + parseFloat(l.repaidAmount), 0);

    return {
        loanRiskScores,
        summary: {
            totalLent: parseFloat(totalLent.toFixed(2)),
            totalBorrowed: parseFloat(totalBorrowed.toFixed(2)),
            totalLentRepaid: parseFloat(totalLentRepaid.toFixed(2)),
            totalBorrowedRepaid: parseFloat(totalBorrowedRepaid.toFixed(2)),
            netPosition: parseFloat((totalLent - totalLentRepaid - (totalBorrowed - totalBorrowedRepaid)).toFixed(2)),
            activeLoans: loans.filter(l => l.status === 'active').length,
            closedLoans: loans.filter(l => l.status === 'repaid').length
        }
    };
}

async function getCashFlowData(userId, startDate, endDate) {
    const dateFilter = {};
    if (startDate) dateFilter[Op.gte] = startDate;
    if (endDate) dateFilter[Op.lte] = endDate;

    const transactions = await Transaction.findAll({
        where: {
            userId,
            ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
        },
        include: [{ model: Category, as: 'category' }],
        order: [['date', 'ASC']]
    });

    const monthlyCashFlow = {};
    transactions.forEach(t => {
        const month = t.date.substring(0, 7);
        if (!monthlyCashFlow[month]) {
            monthlyCashFlow[month] = { income: 0, expense: 0, loan: 0, repayment: 0 };
        }
        if (t.type === 'income') {
            monthlyCashFlow[month].income += parseFloat(t.amount);
        } else if (t.type === 'expense') {
            if (t.transactionType === 'loan') {
                monthlyCashFlow[month].loan += parseFloat(t.amount);
            } else {
                monthlyCashFlow[month].expense += parseFloat(t.amount);
            }
        }
        if (t.transactionType === 'repayment') {
            monthlyCashFlow[month].repayment += parseFloat(t.amount);
        }
    });

    const cashFlowSummary = Object.keys(monthlyCashFlow).map(month => {
        const data = monthlyCashFlow[month];
        const netCashFlow = data.income - data.expense - data.loan + data.repayment;
        return {
            month,
            ...data,
            netCashFlow: parseFloat(netCashFlow.toFixed(2))
        };
    });

    return { monthlyCashFlow: cashFlowSummary };
}

async function getFraudDetectionData(userId, startDate, endDate) {
    const dateFilter = {};
    if (startDate) dateFilter[Op.gte] = startDate;
    if (endDate) dateFilter[Op.lte] = endDate;

    const transactions = await Transaction.findAll({
        where: {
            userId,
            ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
        },
        include: [{ model: Category, as: 'category' }]
    });

    const duplicateBills = detectDuplicateBills(transactions);
    const spendingSpikes = detectSpendingSpikes(transactions);

    return { duplicateBills, spendingSpikes };
}

async function getSubscriptionsData(userId, startDate, endDate) {
    const dateFilter = {};
    if (startDate) dateFilter[Op.gte] = startDate;
    if (endDate) dateFilter[Op.lte] = endDate;

    const transactions = await Transaction.findAll({
        where: {
            userId,
            type: 'expense',
            ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
        },
        include: [{ model: Category, as: 'category' }],
        order: [['date', 'ASC']]
    });

    const recurringPayments = detectRecurringExpenses(transactions);
    const subscriptions = recurringPayments.map(payment => {
        const lastTransaction = transactions
            .filter(t => t.category?.name === payment.category)
            .sort((a, b) => new Date(b.date) - new Date(a.date))[0];

        const nextDate = new Date(lastTransaction.date);
        if (payment.frequency === 'monthly') {
            nextDate.setMonth(nextDate.getMonth() + 1);
        } else if (payment.frequency === 'weekly') {
            nextDate.setDate(nextDate.getDate() + 7);
        }

        return {
            category: payment.category,
            frequency: payment.frequency,
            averageAmount: payment.avgAmount,
            lastPaymentDate: lastTransaction.date,
            nextExpectedDate: nextDate.toISOString().split('T')[0],
            nextExpectedAmount: payment.avgAmount,
            isMissed: false
        };
    });

    return { subscriptions };
}

async function getLifestyleData(userId, startDate, endDate) {
    const dateFilter = {};
    if (startDate) dateFilter[Op.gte] = startDate;
    if (endDate) dateFilter[Op.lte] = endDate;

    const transactions = await Transaction.findAll({
        where: {
            userId,
            type: 'expense',
            ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
        },
        include: [{ model: Category, as: 'category' }]
    });

    const eatingOutCategories = ['Restaurants / Eating Out', 'Food & Beverages'];
    const eatingOutTransactions = transactions.filter(t =>
        eatingOutCategories.some(cat => t.category?.name?.includes(cat))
    );

    return {
        eatingOut: {
            frequency: eatingOutTransactions.length,
            totalSpent: eatingOutTransactions.reduce((sum, t) => sum + parseFloat(t.amount), 0),
            averagePerTransaction: eatingOutTransactions.length > 0
                ? eatingOutTransactions.reduce((sum, t) => sum + parseFloat(t.amount), 0) / eatingOutTransactions.length
                : 0
        }
    };
}

module.exports = {
    getExpensePatterns,
    getPriceIntelligence,
    getSavingsInsights,
    getBudgetPlanning,
    getLoanInsights,
    getCashFlowAnalysis,
    getFraudDetection,
    getSubscriptions,
    getLifestyleInsights,
    getFullReport
};

