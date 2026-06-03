const { Loan, Transaction, Category } = require('../models');
const { Op } = require('sequelize');
const logger = require('../config/logger');

/**
 * Create a new loan
 */
const createLoan = async (req, res) => {
    try {
        const { borrowerName, amount, dateLent, description, dueDate, loanType } = req.body;

        if (!borrowerName || !amount) {
            return res.status(400).json({
                success: false,
                message: 'Person name and amount are required'
            });
        }

        const finalLoanType = loanType || 'lent'; // Default to 'lent' for backward compatibility

        const loan = await Loan.create({
            userId: req.userId,
            borrowerName: borrowerName.trim(),
            amount: parseFloat(amount),
            dateLent: dateLent || new Date().toISOString().split('T')[0],
            description: description || null,
            dueDate: dueDate || null,
            status: 'active',
            repaidAmount: 0.00,
            loanType: finalLoanType
        });

        // Create transaction based on loan type
        // For "lent": expense when giving money
        // For "borrowed": income when receiving money
        let categoryId = req.body.categoryId;
        let loanTransaction = null;
        
        const transactionType = finalLoanType === 'borrowed' ? 'income' : 'expense';
        const personLabel = finalLoanType === 'borrowed' ? 'from' : 'to';
        
        if (!categoryId) {
            // Try to find a loan-related category
            const loanCategory = await Category.findOne({
                where: {
                    type: transactionType,
                    name: { [Op.like]: '%loan%' }
                }
            });
            if (!loanCategory) {
                const firstCategory = await Category.findOne({
                    where: { type: transactionType },
                    order: [['id', 'ASC']]
                });
                categoryId = firstCategory ? firstCategory.id : null;
            } else {
                categoryId = loanCategory.id;
            }
        }

        if (categoryId) {
            loanTransaction = await Transaction.create({
                userId: req.userId,
                categoryId: categoryId,
                type: transactionType,
                amount: parseFloat(amount),
                date: dateLent || new Date().toISOString().split('T')[0],
                remark: `Loan ${personLabel} ${borrowerName}${description ? ': ' + description : ''}`,
                loanId: loan.id,
                transactionType: 'loan'
            });
        }

        const response = {
            success: true,
            message: 'Loan created successfully',
            data: { loan }
        };

        if (loanTransaction) {
            response.data.transaction = loanTransaction;
        }

        res.status(201).json(response);
    } catch (error) {
        logger.error('Create loan error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating loan',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Get all loans for the user
 */
const getLoans = async (req, res) => {
    try {
        const { status } = req.query;

        const where = { userId: req.userId };
        if (status && ['active', 'repaid', 'partially_repaid'].includes(status)) {
            where.status = status;
        }

        const loans = await Loan.findAll({
            where,
            include: [
                {
                    model: Transaction,
                    as: 'transactions',
                    where: { transactionType: { [Op.in]: ['loan', 'repayment'] } },
                    required: false
                }
            ],
            order: [['dateLent', 'DESC']]
        });

        // Calculate remaining amount for each loan
        const loansWithDetails = loans.map(loan => {
            const remaining = parseFloat(loan.amount) - parseFloat(loan.repaidAmount);
            return {
                ...loan.toJSON(),
                remainingAmount: remaining,
                isFullyRepaid: remaining <= 0
            };
        });

        res.json({
            success: true,
            data: { loans: loansWithDetails }
        });
    } catch (error) {
        logger.error('Get loans error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching loans',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Get a single loan
 */
const getLoan = async (req, res) => {
    try {
        const { id } = req.params;

        const loan = await Loan.findOne({
            where: {
                id: parseInt(id),
                userId: req.userId
            },
            include: [
                {
                    model: Transaction,
                    as: 'transactions',
                    where: { transactionType: { [Op.in]: ['loan', 'repayment'] } },
                    required: false,
                    order: [['date', 'DESC']]
                }
            ]
        });

        if (!loan) {
            return res.status(404).json({
                success: false,
                message: 'Loan not found'
            });
        }

        const remaining = parseFloat(loan.amount) - parseFloat(loan.repaidAmount);

        res.json({
            success: true,
            data: {
                loan: {
                    ...loan.toJSON(),
                    remainingAmount: remaining,
                    isFullyRepaid: remaining <= 0
                }
            }
        });
    } catch (error) {
        logger.error('Get loan error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching loan',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Record a repayment
 */
const recordRepayment = async (req, res) => {
    try {
        const { id } = req.params;
        const { amount, date, remark, categoryId } = req.body;

        if (!amount || parseFloat(amount) <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Valid repayment amount is required'
            });
        }

        const loan = await Loan.findOne({
            where: {
                id: parseInt(id),
                userId: req.userId
            }
        });

        if (!loan) {
            return res.status(404).json({
                success: false,
                message: 'Loan not found'
            });
        }

        const repaymentAmount = parseFloat(amount);
        const currentRepaid = parseFloat(loan.repaidAmount);
        const loanAmount = parseFloat(loan.amount);
        const newRepaidAmount = currentRepaid + repaymentAmount;

        // Update loan status
        let newStatus = loan.status;
        if (newRepaidAmount >= loanAmount) {
            newStatus = 'repaid';
        } else if (newRepaidAmount > 0) {
            newStatus = 'partially_repaid';
        }

        await loan.update({
            repaidAmount: newRepaidAmount,
            status: newStatus
        });

        // Create transaction for repayment based on loan type
        // For "lent" loans: income when repaid (getting money back)
        // For "borrowed" loans: expense when repaid (paying money back)
        let repaymentCategoryId = categoryId;
        let repaymentTransaction = null;
        
        const repaymentTransactionType = loan.loanType === 'borrowed' ? 'expense' : 'income';
        const repaymentLabel = loan.loanType === 'borrowed' ? 'to' : 'from';
        
        if (!repaymentCategoryId) {
            // Try to find a loan-related category
            const repaymentCategory = await Category.findOne({
                where: {
                    type: repaymentTransactionType,
                    name: { [Op.like]: '%loan%' }
                }
            });
            if (!repaymentCategory) {
                const firstCategory = await Category.findOne({
                    where: { type: repaymentTransactionType },
                    order: [['id', 'ASC']]
                });
                repaymentCategoryId = firstCategory ? firstCategory.id : null;
            } else {
                repaymentCategoryId = repaymentCategory.id;
            }
        }

        if (repaymentCategoryId) {
            repaymentTransaction = await Transaction.create({
                userId: req.userId,
                categoryId: repaymentCategoryId,
                type: repaymentTransactionType,
                amount: repaymentAmount,
                date: date || new Date().toISOString().split('T')[0],
                remark: remark || `Repayment ${repaymentLabel} ${loan.borrowerName}`,
                loanId: loan.id,
                transactionType: 'repayment'
            });
        }

        const remaining = loanAmount - newRepaidAmount;

        const response = {
            success: true,
            message: 'Repayment recorded successfully',
            data: {
                loan: {
                    ...loan.toJSON(),
                    repaidAmount: newRepaidAmount,
                    status: newStatus,
                    remainingAmount: remaining,
                    isFullyRepaid: remaining <= 0
                }
            }
        };

        if (repaymentTransaction) {
            response.data.transaction = repaymentTransaction;
        }

        res.json(response);
    } catch (error) {
        logger.error('Record repayment error:', error);
        res.status(500).json({
            success: false,
            message: 'Error recording repayment',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Update a loan
 */
const updateLoan = async (req, res) => {
    try {
        const { id } = req.params;
        const { borrowerName, description, dueDate } = req.body;

        const loan = await Loan.findOne({
            where: {
                id: parseInt(id),
                userId: req.userId
            }
        });

        if (!loan) {
            return res.status(404).json({
                success: false,
                message: 'Loan not found'
            });
        }

        const updateData = {};
        if (borrowerName) updateData.borrowerName = borrowerName.trim();
        if (description !== undefined) updateData.description = description;
        if (dueDate !== undefined) updateData.dueDate = dueDate;

        await loan.update(updateData);

        const remaining = parseFloat(loan.amount) - parseFloat(loan.repaidAmount);

        res.json({
            success: true,
            message: 'Loan updated successfully',
            data: {
                loan: {
                    ...loan.toJSON(),
                    remainingAmount: remaining,
                    isFullyRepaid: remaining <= 0
                }
            }
        });
    } catch (error) {
        logger.error('Update loan error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating loan',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Delete a loan
 */
const deleteLoan = async (req, res) => {
    try {
        const { id } = req.params;

        const loan = await Loan.findOne({
            where: {
                id: parseInt(id),
                userId: req.userId
            }
        });

        if (!loan) {
            return res.status(404).json({
                success: false,
                message: 'Loan not found'
            });
        }

        await loan.destroy();

        res.json({
            success: true,
            message: 'Loan deleted successfully'
        });
    } catch (error) {
        logger.error('Delete loan error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting loan',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Get loan summary
 */
const getLoanSummary = async (req, res) => {
    try {
        const loans = await Loan.findAll({
            where: { userId: req.userId }
        });

        const totalLent = loans.reduce((sum, loan) => sum + parseFloat(loan.amount), 0);
        const totalRepaid = loans.reduce((sum, loan) => sum + parseFloat(loan.repaidAmount), 0);
        const totalOutstanding = totalLent - totalRepaid;

        const activeLoans = loans.filter(loan => loan.status === 'active').length;
        const repaidLoans = loans.filter(loan => loan.status === 'repaid').length;
        const partiallyRepaidLoans = loans.filter(loan => loan.status === 'partially_repaid').length;

        res.json({
            success: true,
            data: {
                summary: {
                    totalLent,
                    totalRepaid,
                    totalOutstanding,
                    activeLoans,
                    repaidLoans,
                    partiallyRepaidLoans,
                    totalLoans: loans.length
                }
            }
        });
    } catch (error) {
        logger.error('Get loan summary error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching loan summary',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

module.exports = {
    createLoan,
    getLoans,
    getLoan,
    recordRepayment,
    updateLoan,
    deleteLoan,
    getLoanSummary
};

