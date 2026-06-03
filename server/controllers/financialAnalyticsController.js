const analyticsService = require('../services/analyticsService');
const forecastingService = require('../services/forecastingService');
const itemIntelligenceService = require('../services/itemIntelligenceService');
const scenarioSimulationService = require('../services/scenarioSimulationService');
const riskAlertsService = require('../services/riskAlertsService');
const budgetIntelligenceService = require('../services/budgetIntelligenceService');
const anomalyDetectionService = require('../services/anomalyDetectionService');
const nlpService = require('../services/nlpService');
const personalizedSavingsService = require('../services/personalizedSavingsService');

/**
 * Financial Analytics & Forecasting Controller
 * Provides comprehensive financial analytics and predictions
 */
class FinancialAnalyticsController {
    /**
     * Get comprehensive analytics summary
     * GET /api/analytics/summary
     */
    async getAnalyticsSummary(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required (YYYY-MM-DD format)'
                });
            }

            const summary = await analyticsService.getAnalyticsSummary(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: summary
            });
        } catch (error) {
            console.error('Error getting analytics summary:', error);
            res.status(500).json({
                success: false,
                message: 'Error retrieving analytics summary',
                error: error.message
            });
        }
    }

    /**
     * Get cash flow analysis
     * GET /api/analytics/cash-flow
     */
    async getCashFlowAnalysis(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const analysis = await analyticsService.getCashFlowAnalysis(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: analysis
            });
        } catch (error) {
            console.error('Error getting cash flow analysis:', error);
            res.status(500).json({
                success: false,
                message: 'Error retrieving cash flow analysis',
                error: error.message
            });
        }
    }

    /**
     * Get category trends
     * GET /api/analytics/category-trends
     */
    async getCategoryTrends(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const trends = await analyticsService.getCategoryTrends(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: trends
            });
        } catch (error) {
            console.error('Error getting category trends:', error);
            res.status(500).json({
                success: false,
                message: 'Error retrieving category trends',
                error: error.message
            });
        }
    }

    /**
     * Get item-level analysis
     * GET /api/analytics/items
     */
    async getItemLevelAnalysis(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const analysis = await analyticsService.getItemLevelAnalysis(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: analysis
            });
        } catch (error) {
            console.error('Error getting item-level analysis:', error);
            res.status(500).json({
                success: false,
                message: 'Error retrieving item-level analysis',
                error: error.message
            });
        }
    }

    /**
     * Detect cost leakage
     * GET /api/analytics/cost-leakage
     */
    async getCostLeakage(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const leakage = await analyticsService.detectCostLeakage(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: leakage
            });
        } catch (error) {
            console.error('Error detecting cost leakage:', error);
            res.status(500).json({
                success: false,
                message: 'Error detecting cost leakage',
                error: error.message
            });
        }
    }

    /**
     * Forecast next week
     * GET /api/forecast/week
     */
    async forecastNextWeek(req, res) {
        try {
            const userId = req.user.id;
            const { startDate } = req.query;

            const forecast = await forecastingService.forecastNextWeek(
                userId,
                startDate ? new Date(startDate) : new Date()
            );

            res.json({
                success: true,
                data: forecast
            });
        } catch (error) {
            console.error('Error forecasting next week:', error);
            res.status(500).json({
                success: false,
                message: 'Error generating weekly forecast',
                error: error.message
            });
        }
    }

    /**
     * Forecast next month
     * GET /api/forecast/month
     */
    async forecastNextMonth(req, res) {
        try {
            const userId = req.user.id;
            const { monthStart } = req.query;

            const forecast = await forecastingService.forecastNextMonth(
                userId,
                monthStart ? new Date(monthStart) : new Date()
            );

            res.json({
                success: true,
                data: forecast
            });
        } catch (error) {
            console.error('Error forecasting next month:', error);
            res.status(500).json({
                success: false,
                message: 'Error generating monthly forecast',
                error: error.message
            });
        }
    }

    /**
     * Forecast next year
     * GET /api/forecast/year
     */
    async forecastNextYear(req, res) {
        try {
            const userId = req.user.id;
            const { yearStart } = req.query;

            const forecast = await forecastingService.forecastNextYear(
                userId,
                yearStart ? new Date(yearStart) : new Date()
            );

            res.json({
                success: true,
                data: forecast
            });
        } catch (error) {
            console.error('Error forecasting next year:', error);
            res.status(500).json({
                success: false,
                message: 'Error generating yearly forecast',
                error: error.message
            });
        }
    }

    /**
     * Forecast item purchase
     * GET /api/forecast/item/:itemName
     */
    async forecastItemPurchase(req, res) {
        try {
            const userId = req.user.id;
            const { itemName } = req.params;
            const { startDate } = req.query;

            const forecast = await forecastingService.forecastItemPurchase(
                userId,
                itemName,
                startDate ? new Date(startDate) : new Date()
            );

            res.json({
                success: true,
                data: forecast
            });
        } catch (error) {
            console.error('Error forecasting item purchase:', error);
            res.status(500).json({
                success: false,
                message: 'Error generating item forecast',
                error: error.message
            });
        }
    }

    /**
     * Get item intelligence
     * GET /api/intelligence/items
     */
    async getItemIntelligence(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const intelligence = await itemIntelligenceService.getItemIntelligence(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: intelligence
            });
        } catch (error) {
            console.error('Error getting item intelligence:', error);
            res.status(500).json({
                success: false,
                message: 'Error retrieving item intelligence',
                error: error.message
            });
        }
    }

    /**
     * Detect recurring items
     * GET /api/intelligence/recurring-items
     */
    async getRecurringItems(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate, minOccurrences } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const items = await itemIntelligenceService.detectRecurringItems(
                userId,
                new Date(startDate),
                new Date(endDate),
                minOccurrences ? parseInt(minOccurrences) : 3
            );

            res.json({
                success: true,
                data: items
            });
        } catch (error) {
            console.error('Error detecting recurring items:', error);
            res.status(500).json({
                success: false,
                message: 'Error detecting recurring items',
                error: error.message
            });
        }
    }

    /**
     * Predict next purchase for an item
     * GET /api/intelligence/predict-purchase/:itemName
     */
    async predictNextPurchase(req, res) {
        try {
            const userId = req.user.id;
            const { itemName } = req.params;

            const prediction = await itemIntelligenceService.predictNextPurchase(
                userId,
                itemName
            );

            res.json({
                success: true,
                data: prediction
            });
        } catch (error) {
            console.error('Error predicting next purchase:', error);
            res.status(500).json({
                success: false,
                message: 'Error predicting next purchase',
                error: error.message
            });
        }
    }

    /**
     * Track price changes
     * GET /api/intelligence/price-tracking/:itemName
     */
    async trackPriceChanges(req, res) {
        try {
            const userId = req.user.id;
            const { itemName } = req.params;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const tracking = await itemIntelligenceService.trackPriceChanges(
                userId,
                itemName,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: tracking
            });
        } catch (error) {
            console.error('Error tracking price changes:', error);
            res.status(500).json({
                success: false,
                message: 'Error tracking price changes',
                error: error.message
            });
        }
    }

    /**
     * Simulate income change
     * POST /api/simulation/income-change
     */
    async simulateIncomeChange(req, res) {
        try {
            const userId = req.user.id;
            const { incomeChangePercent, startDate, endDate } = req.body;

            if (incomeChangePercent === undefined) {
                return res.status(400).json({
                    success: false,
                    message: 'incomeChangePercent is required'
                });
            }

            const simulation = await scenarioSimulationService.simulateIncomeChange(
                userId,
                incomeChangePercent,
                startDate ? new Date(startDate) : new Date(),
                endDate ? new Date(endDate) : new Date()
            );

            res.json({
                success: true,
                data: simulation
            });
        } catch (error) {
            console.error('Error simulating income change:', error);
            res.status(500).json({
                success: false,
                message: 'Error simulating income change',
                error: error.message
            });
        }
    }

    /**
     * Simulate item price increase
     * POST /api/simulation/item-price
     */
    async simulateItemPriceIncrease(req, res) {
        try {
            const userId = req.user.id;
            const { itemName, priceIncreasePercent, startDate, endDate } = req.body;

            if (!itemName || priceIncreasePercent === undefined) {
                return res.status(400).json({
                    success: false,
                    message: 'itemName and priceIncreasePercent are required'
                });
            }

            const simulation = await scenarioSimulationService.simulateItemPriceIncrease(
                userId,
                itemName,
                priceIncreasePercent,
                startDate ? new Date(startDate) : new Date(),
                endDate ? new Date(endDate) : new Date()
            );

            res.json({
                success: true,
                data: simulation
            });
        } catch (error) {
            console.error('Error simulating item price increase:', error);
            res.status(500).json({
                success: false,
                message: 'Error simulating item price increase',
                error: error.message
            });
        }
    }

    /**
     * Simulate item removal
     * POST /api/simulation/item-removal
     */
    async simulateItemRemoval(req, res) {
        try {
            const userId = req.user.id;
            const { itemNames, startDate, endDate } = req.body;

            if (!itemNames || !Array.isArray(itemNames) || itemNames.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'itemNames array is required'
                });
            }

            const simulation = await scenarioSimulationService.simulateItemRemoval(
                userId,
                itemNames,
                startDate ? new Date(startDate) : new Date(),
                endDate ? new Date(endDate) : new Date()
            );

            res.json({
                success: true,
                data: simulation
            });
        } catch (error) {
            console.error('Error simulating item removal:', error);
            res.status(500).json({
                success: false,
                message: 'Error simulating item removal',
                error: error.message
            });
        }
    }

    /**
     * Run multiple scenarios
     * POST /api/simulation/multiple
     */
    async runMultipleScenarios(req, res) {
        try {
            const userId = req.user.id;
            const { scenarios, startDate, endDate } = req.body;

            if (!scenarios) {
                return res.status(400).json({
                    success: false,
                    message: 'scenarios object is required'
                });
            }

            const results = await scenarioSimulationService.runMultipleScenarios(
                userId,
                scenarios,
                startDate ? new Date(startDate) : new Date(),
                endDate ? new Date(endDate) : new Date()
            );

            res.json({
                success: true,
                data: results
            });
        } catch (error) {
            console.error('Error running multiple scenarios:', error);
            res.status(500).json({
                success: false,
                message: 'Error running scenarios',
                error: error.message
            });
        }
    }

    /**
     * Calculate risk score
     * GET /api/risk/score
     */
    async calculateRiskScore(req, res) {
        try {
            const userId = req.user.id;
            const { riskDate, safetyThreshold } = req.query;

            const riskScore = await riskAlertsService.calculateRiskScore(
                userId,
                riskDate ? new Date(riskDate) : new Date(),
                safetyThreshold ? parseFloat(safetyThreshold) : null
            );

            res.json({
                success: true,
                data: riskScore
            });
        } catch (error) {
            console.error('Error calculating risk score:', error);
            res.status(500).json({
                success: false,
                message: 'Error calculating risk score',
                error: error.message
            });
        }
    }

    /**
     * Get active alerts
     * GET /api/risk/alerts
     */
    async getActiveAlerts(req, res) {
        try {
            const userId = req.user.id;

            const alerts = await riskAlertsService.getActiveAlerts(userId);

            res.json({
                success: true,
                data: alerts
            });
        } catch (error) {
            console.error('Error getting active alerts:', error);
            res.status(500).json({
                success: false,
                message: 'Error retrieving alerts',
                error: error.message
            });
        }
    }

    /**
     * Get recent risk scores
     * GET /api/risk/history
     */
    async getRecentRiskScores(req, res) {
        try {
            const userId = req.user.id;
            const { limit } = req.query;

            const scores = await riskAlertsService.getRecentRiskScores(
                userId,
                limit ? parseInt(limit) : 10
            );

            res.json({
                success: true,
                data: scores
            });
        } catch (error) {
            console.error('Error getting recent risk scores:', error);
            res.status(500).json({
                success: false,
                message: 'Error retrieving risk scores',
                error: error.message
            });
        }
    }

    /**
     * Generate budget recommendations
     * GET /api/budget/recommendations
     */
    async generateBudgetRecommendations(req, res) {
        try {
            const userId = req.user.id;
            const { monthStart, targetSavingsRate } = req.query;

            const recommendations = await budgetIntelligenceService.generateBudgetRecommendations(
                userId,
                monthStart ? new Date(monthStart) : new Date(),
                targetSavingsRate ? parseFloat(targetSavingsRate) : 20
            );

            res.json({
                success: true,
                data: recommendations
            });
        } catch (error) {
            console.error('Error generating budget recommendations:', error);
            res.status(500).json({
                success: false,
                message: 'Error generating budget recommendations',
                error: error.message
            });
        }
    }

    /**
     * Generate item-level budget caps
     * GET /api/budget/item-caps
     */
    async generateItemLevelBudgetCaps(req, res) {
        try {
            const userId = req.user.id;
            const { monthStart } = req.query;

            const caps = await budgetIntelligenceService.generateItemLevelBudgetCaps(
                userId,
                monthStart ? new Date(monthStart) : new Date()
            );

            res.json({
                success: true,
                data: caps
            });
        } catch (error) {
            console.error('Error generating item-level budget caps:', error);
            res.status(500).json({
                success: false,
                message: 'Error generating item-level budget caps',
                error: error.message
            });
        }
    }

    /**
     * Predict budget failure
     * GET /api/budget/predict-failure/:budgetId
     */
    async predictBudgetFailure(req, res) {
        try {
            const userId = req.user.id;
            const { budgetId } = req.params;

            const prediction = await budgetIntelligenceService.predictBudgetFailure(
                userId,
                parseInt(budgetId)
            );

            res.json({
                success: true,
                data: prediction
            });
        } catch (error) {
            console.error('Error predicting budget failure:', error);
            res.status(500).json({
                success: false,
                message: 'Error predicting budget failure',
                error: error.message
            });
        }
    }

    /**
     * Detect price anomalies for an item
     * GET /api/anomaly/item/:itemName
     */
    async detectItemPriceAnomalies(req, res) {
        try {
            const userId = req.user.id;
            const { itemName } = req.params;
            const { startDate, endDate, method, threshold } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const anomalies = await anomalyDetectionService.detectItemPriceAnomalies(
                userId,
                itemName,
                new Date(startDate),
                new Date(endDate),
                { method, threshold: threshold ? parseFloat(threshold) : undefined }
            );

            res.json({
                success: true,
                data: anomalies
            });
        } catch (error) {
            console.error('Error detecting price anomalies:', error);
            res.status(500).json({
                success: false,
                message: 'Error detecting price anomalies',
                error: error.message
            });
        }
    }

    /**
     * Detect all price anomalies
     * GET /api/anomaly/all
     */
    async detectAllPriceAnomalies(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const anomalies = await anomalyDetectionService.detectAllPriceAnomalies(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: anomalies
            });
        } catch (error) {
            console.error('Error detecting all price anomalies:', error);
            res.status(500).json({
                success: false,
                message: 'Error detecting price anomalies',
                error: error.message
            });
        }
    }

    /**
     * Detect pricing errors
     * GET /api/anomaly/errors
     */
    async detectPricingErrors(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const errors = await anomalyDetectionService.detectPricingErrors(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: errors
            });
        } catch (error) {
            console.error('Error detecting pricing errors:', error);
            res.status(500).json({
                success: false,
                message: 'Error detecting pricing errors',
                error: error.message
            });
        }
    }

    /**
     * Analyze bill item notes with NLP
     * GET /api/nlp/analyze-notes
     */
    async analyzeBillItemNotes(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const analysis = await nlpService.analyzeBillItemNotes(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: analysis
            });
        } catch (error) {
            console.error('Error analyzing bill item notes:', error);
            res.status(500).json({
                success: false,
                message: 'Error analyzing bill item notes',
                error: error.message
            });
        }
    }

    /**
     * Extract keywords from item descriptions
     * GET /api/nlp/keywords
     */
    async extractKeywords(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const keywords = await nlpService.extractKeywords(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: keywords
            });
        } catch (error) {
            console.error('Error extracting keywords:', error);
            res.status(500).json({
                success: false,
                message: 'Error extracting keywords',
                error: error.message
            });
        }
    }

    /**
     * Suggest category for item
     * POST /api/nlp/suggest-category
     */
    async suggestCategory(req, res) {
        try {
            const { itemName, description } = req.body;

            if (!itemName) {
                return res.status(400).json({
                    success: false,
                    message: 'itemName is required'
                });
            }

            const suggestion = await nlpService.suggestCategory(itemName, description);

            res.json({
                success: true,
                data: suggestion
            });
        } catch (error) {
            console.error('Error suggesting category:', error);
            res.status(500).json({
                success: false,
                message: 'Error suggesting category',
                error: error.message
            });
        }
    }

    /**
     * Get personalized savings recommendations
     * GET /api/savings/recommendations
     */
    async getSavingsRecommendations(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate, targetSavingsRate, minImpact } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const preferences = {
                targetSavingsRate: targetSavingsRate ? parseFloat(targetSavingsRate) : undefined,
                minImpact: minImpact ? parseFloat(minImpact) : undefined
            };

            const recommendations = await personalizedSavingsService.getSavingsRecommendations(
                userId,
                new Date(startDate),
                new Date(endDate),
                preferences
            );

            res.json({
                success: true,
                data: recommendations
            });
        } catch (error) {
            console.error('Error getting savings recommendations:', error);
            res.status(500).json({
                success: false,
                message: 'Error getting savings recommendations',
                error: error.message
            });
        }
    }

    /**
     * Get quick wins (easy, high-impact recommendations)
     * GET /api/savings/quick-wins
     */
    async getQuickWins(req, res) {
        try {
            const userId = req.user.id;
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate are required'
                });
            }

            const quickWins = await personalizedSavingsService.getQuickWins(
                userId,
                new Date(startDate),
                new Date(endDate)
            );

            res.json({
                success: true,
                data: quickWins
            });
        } catch (error) {
            console.error('Error getting quick wins:', error);
            res.status(500).json({
                success: false,
                message: 'Error getting quick wins',
                error: error.message
            });
        }
    }
}

module.exports = new FinancialAnalyticsController();

