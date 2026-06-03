# Deep Financial Analytics & Forecasting System

## Overview

This system provides comprehensive financial analytics and forecasting capabilities, going beyond basic totals to deliver deep, item-level intelligence. It analyzes historical income, expenses, and billing item data to predict future financial behavior and identify risks.

## Architecture

### Service-Based Architecture

The system follows a clean service-based architecture with clear separation of concerns:

```
┌─────────────────────────────────────────────────────────┐
│                    API Layer (Controllers)                │
│         financialAnalyticsController.js                  │
└─────────────────────────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        │                   │                   │
┌───────▼────────┐  ┌──────▼────────┐  ┌──────▼────────┐
│ Analytics      │  │ Forecasting   │  │ Intelligence   │
│ Service        │  │ Service       │  │ Services       │
└────────────────┘  └───────────────┘  └────────────────┘
        │                   │                   │
        └───────────────────┼───────────────────┘
                            │
┌───────────────────────────▼───────────────────────────┐
│              Data Layer (Models)                      │
│  Transaction, BillItem, Category, ForecastResult,     │
│  RiskScore                                             │
└───────────────────────────────────────────────────────┘
```

### Core Services

1. **Analytics Service** (`analyticsService.js`)
   - Cash flow analysis
   - Savings rate calculation
   - Category-wise spending trends
   - Item-level consumption analysis
   - Billing frequency patterns
   - Cost leakage detection

2. **Forecasting Service** (`forecastingService.js`)
   - Next week expenses (daily breakdown)
   - Next month income/expenses/savings
   - Next year long-term trends
   - Category-level forecasts
   - Item-level purchase predictions

3. **Item Intelligence Service** (`itemIntelligenceService.js`)
   - Recurring item detection
   - Next purchase date prediction
   - Price change tracking & inflation
   - Cost leakage identification

4. **Scenario Simulation Service** (`scenarioSimulationService.js`)
   - Income change simulation
   - Item price increase simulation
   - Item removal simulation
   - Category budget change simulation
   - Multiple scenario analysis

5. **Risk & Alerts Service** (`riskAlertsService.js`)
   - Cash flow risk scoring
   - Overspending risk detection
   - Savings threshold risk
   - Category-level risk analysis
   - Human-readable alert generation

6. **Budget Intelligence Service** (`budgetIntelligenceService.js`)
   - Auto-budget generation
   - Item-level budget caps
   - Budget failure prediction

## Database Schema

### New Models

#### ForecastResult
Stores forecast predictions for different time periods and granularities.

**Fields:**
- `userId` - User reference
- `forecastType` - 'week', 'month', or 'year'
- `forecastDate` - Start date of forecast period
- `categoryId` - Optional category-specific forecast
- `itemName` - Optional item-specific forecast
- `predictedIncome` - Predicted income amount
- `predictedExpense` - Predicted expense amount
- `predictedSavings` - Predicted savings
- `confidence` - Confidence score (0-1)
- `method` - Forecasting method used
- `metadata` - Additional forecast data
- `dailyBreakdown` - Daily predictions for weekly forecasts

#### RiskScore
Stores risk assessments and alerts.

**Fields:**
- `userId` - User reference
- `riskDate` - Date for which risk is calculated
- `overallRiskScore` - Overall risk (0-100)
- `cashFlowRisk` - Cash flow risk score
- `overspendingRisk` - Overspending risk score
- `savingsRisk` - Savings risk score
- `categoryRisks` - JSON object with category-level risks
- `alerts` - Array of generated alerts
- `projectedCashFlow` - Projected cash flow
- `projectedSavings` - Projected savings
- `safetyThreshold` - User-defined safety threshold

### Enhanced Models

#### BillItem
Added fields for item-level analysis:
- `categoryId` - Direct category reference for items
- `itemDate` - Date of item purchase (can differ from transaction date)

## API Endpoints

All endpoints require authentication via JWT token.

### Analytics Endpoints

#### GET `/api/financial-analytics/analytics/summary`
Get comprehensive analytics summary.

**Query Parameters:**
- `startDate` (required) - Start date (YYYY-MM-DD)
- `endDate` (required) - End date (YYYY-MM-DD)

**Response:**
```json
{
  "success": true,
  "data": {
    "period": { "startDate": "...", "endDate": "..." },
    "cashFlow": { ... },
    "categoryTrends": [ ... ],
    "itemAnalysis": { ... },
    "billingPatterns": { ... },
    "costLeakage": { ... }
  }
}
```

#### GET `/api/financial-analytics/analytics/cash-flow`
Get cash flow analysis.

**Query Parameters:**
- `startDate` (required)
- `endDate` (required)

#### GET `/api/financial-analytics/analytics/category-trends`
Get category-wise spending trends.

#### GET `/api/financial-analytics/analytics/items`
Get item-level analysis.

#### GET `/api/financial-analytics/analytics/cost-leakage`
Detect high-frequency low-cost items causing cost leakage.

### Forecasting Endpoints

#### GET `/api/financial-analytics/forecast/week`
Forecast next week expenses with daily breakdown.

**Query Parameters:**
- `startDate` (optional) - Start date for forecast

**Response:**
```json
{
  "success": true,
  "data": {
    "forecastType": "week",
    "totalPredictedExpense": 1250.50,
    "dailyBreakdown": [
      {
        "date": "2024-01-15",
        "dayOfWeek": "Monday",
        "predictedExpense": 150.25,
        "confidence": 0.75
      },
      ...
    ],
    "confidence": 0.75,
    "method": "moving_average"
  }
}
```

#### GET `/api/financial-analytics/forecast/month`
Forecast next month (income, expenses, savings).

**Query Parameters:**
- `monthStart` (optional) - First day of month

#### GET `/api/financial-analytics/forecast/year`
Forecast next year with monthly breakdown.

#### GET `/api/financial-analytics/forecast/item/:itemName`
Forecast next purchase date and price for a specific item.

### Item Intelligence Endpoints

#### GET `/api/financial-analytics/intelligence/items`
Get comprehensive item intelligence.

#### GET `/api/financial-analytics/intelligence/recurring-items`
Detect recurring items.

**Query Parameters:**
- `startDate` (required)
- `endDate` (required)
- `minOccurrences` (optional, default: 3)

#### GET `/api/financial-analytics/intelligence/predict-purchase/:itemName`
Predict next purchase date for an item.

#### GET `/api/financial-analytics/intelligence/price-tracking/:itemName`
Track price changes and inflation for an item.

### Scenario Simulation Endpoints

#### POST `/api/financial-analytics/simulation/income-change`
Simulate income increase/decrease.

**Request Body:**
```json
{
  "incomeChangePercent": -10,
  "startDate": "2024-01-01",
  "endDate": "2024-01-31"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "scenario": "income_change",
    "incomeChangePercent": -10,
    "baseline": { ... },
    "projected": { ... },
    "impact": {
      "savingsChange": -250.00,
      "riskLevel": "medium",
      "canMaintainLifestyle": true
    }
  }
}
```

#### POST `/api/financial-analytics/simulation/item-price`
Simulate item price increase.

**Request Body:**
```json
{
  "itemName": "Coffee",
  "priceIncreasePercent": 15,
  "startDate": "2024-01-01",
  "endDate": "2024-01-31"
}
```

#### POST `/api/financial-analytics/simulation/item-removal`
Simulate removal of specific items.

**Request Body:**
```json
{
  "itemNames": ["Coffee", "Snacks"],
  "startDate": "2024-01-01",
  "endDate": "2024-01-31"
}
```

#### POST `/api/financial-analytics/simulation/multiple`
Run multiple scenarios simultaneously.

**Request Body:**
```json
{
  "scenarios": {
    "incomeChange": -5,
    "itemPriceIncreases": [
      { "itemName": "Gas", "priceIncreasePercent": 10 }
    ],
    "itemsToRemove": ["Magazine subscription"],
    "categoryBudgetChanges": [
      { "categoryId": 5, "budgetChangePercent": -15 }
    ]
  },
  "startDate": "2024-01-01",
  "endDate": "2024-01-31"
}
```

### Risk & Alerts Endpoints

#### GET `/api/financial-analytics/risk/score`
Calculate comprehensive risk score.

**Query Parameters:**
- `riskDate` (optional) - Date for risk calculation
- `safetyThreshold` (optional) - Minimum savings threshold

**Response:**
```json
{
  "success": true,
  "data": {
    "riskDate": "2024-01-15",
    "overallRiskScore": 45,
    "cashFlowRisk": 30,
    "overspendingRisk": 50,
    "savingsRisk": 55,
    "riskLevel": "medium",
    "alerts": [
      {
        "type": "category_overspending",
        "severity": "medium",
        "message": "You are likely to exceed your Food budget next month by approximately 18%",
        "categoryName": "Food",
        "action": "Monitor your Food spending closely"
      }
    ]
  }
}
```

#### GET `/api/financial-analytics/risk/alerts`
Get active alerts for the user.

#### GET `/api/financial-analytics/risk/history`
Get recent risk scores.

**Query Parameters:**
- `limit` (optional, default: 10)

### Budget Intelligence Endpoints

#### GET `/api/financial-analytics/budget/recommendations`
Auto-generate budget recommendations for next month.

**Query Parameters:**
- `monthStart` (optional) - First day of month
- `targetSavingsRate` (optional, default: 20) - Target savings rate (0-100)

**Response:**
```json
{
  "success": true,
  "data": {
    "month": "2024-02",
    "projectedIncome": 5000.00,
    "targetSavingsRate": 20,
    "targetSavings": 1000.00,
    "targetExpenses": 4000.00,
    "recommendations": [
      {
        "categoryId": 1,
        "categoryName": "Food",
        "priority": 1,
        "recommendedBudget": 800.00,
        "historicalAverage": 750.00,
        "adjustment": "increase",
        "reasoning": "Increase by 6.7% based on upward trend"
      },
      ...
    ]
  }
}
```

#### GET `/api/financial-analytics/budget/item-caps`
Generate item-level budget caps.

#### GET `/api/financial-analytics/budget/predict-failure/:budgetId`
Predict if a budget will fail.

**Response:**
```json
{
  "success": true,
  "data": {
    "budgetId": 123,
    "willFail": true,
    "failureProbability": 75,
    "overall": {
      "budgeted": 4000.00,
      "spent": 2500.00,
      "projected": 4200.00,
      "projectedOverspend": 200.00,
      "riskLevel": "medium"
    },
    "categoryFailures": [
      {
        "categoryName": "Entertainment",
        "budgeted": 300.00,
        "spent": 250.00,
        "projected": 350.00,
        "overspend": 50.00,
        "overspendPercent": 16.67,
        "riskLevel": "medium"
      }
    ]
  }
}
```

## Forecasting Methods

### Moving Average
Baseline method using historical averages. Used for:
- Weekly forecasts
- Short-term predictions
- Items with limited history

### Seasonal Adjustment
Adjusts predictions based on seasonal patterns. Used for:
- Monthly forecasts
- Category-level predictions
- Detecting monthly spending patterns

### Trend Analysis
Analyzes long-term trends and growth rates. Used for:
- Yearly forecasts
- Long-term projections
- Income/expense growth patterns

### Hybrid
Combines multiple methods for better accuracy. Used for:
- Complex forecasts
- When multiple patterns are detected
- High-confidence predictions

## Key Features

### 1. Explainable Predictions
All forecasts include:
- Confidence scores
- Method used
- Historical data points
- Reasoning/metadata

### 2. Item-Level Intelligence
- Detects recurring purchases
- Predicts next purchase dates
- Tracks price changes and inflation
- Identifies cost leakage from frequent small purchases

### 3. Risk Detection
- Multi-dimensional risk scoring
- Category-level risk analysis
- Human-readable alerts
- Actionable recommendations

### 4. Scenario Simulation
- What-if analysis for income changes
- Price increase impact
- Item removal savings
- Combined scenario analysis

### 5. Budget Intelligence
- Auto-generated budget recommendations
- Item-level budget caps
- Budget failure prediction
- Category-wise allocation

## Usage Examples

### Example 1: Get Weekly Forecast
```javascript
// GET /api/financial-analytics/forecast/week?startDate=2024-01-15
// Returns daily expense predictions for the next 7 days
```

### Example 2: Simulate Income Decrease
```javascript
// POST /api/financial-analytics/simulation/income-change
{
  "incomeChangePercent": -15,
  "startDate": "2024-02-01",
  "endDate": "2024-02-29"
}
// Shows impact on savings, cash flow, and risk level
```

### Example 3: Detect Cost Leakage
```javascript
// GET /api/financial-analytics/analytics/cost-leakage?startDate=2023-10-01&endDate=2024-01-31
// Identifies high-frequency, low-cost items that add up significantly
```

### Example 4: Get Budget Recommendations
```javascript
// GET /api/financial-analytics/budget/recommendations?targetSavingsRate=25
// Auto-generates budget allocations across categories
```

## Data Requirements

### Minimum Data for Accurate Forecasts

- **Weekly Forecasts**: At least 4 weeks of historical data
- **Monthly Forecasts**: At least 3 months of historical data
- **Yearly Forecasts**: At least 1 year of historical data
- **Item Predictions**: At least 3 purchases of the item

### Confidence Scores

- **0.9+**: High confidence (sufficient historical data)
- **0.7-0.9**: Medium confidence (moderate data)
- **0.5-0.7**: Low confidence (limited data)
- **<0.5**: Very low confidence (insufficient data)

## Performance Considerations

- Forecasts are cached in the database for quick retrieval
- Historical data queries are optimized with indexes
- Category and item analysis uses efficient grouping
- Risk calculations run asynchronously when possible

## Extensibility

The system is designed for future enhancements:

1. **AI/ML Integration**: Forecasting methods can be replaced with ML models
2. **Additional Forecast Methods**: New methods can be added to the forecasting service
3. **Custom Risk Metrics**: Risk calculation can be extended with custom metrics
4. **External Data Integration**: Can integrate with external economic indicators

## Migration

Run the following migrations to set up the database:

```bash
# Run migrations
node server_b/migrations/runMigrations.js

# Or run individually:
# - 024_add_category_to_bill_items.js
# - 025_create_forecast_results.js
# - 026_create_risk_scores.js
```

## Testing

Example test scenarios:

1. **Test Weekly Forecast**: Verify daily breakdown sums to weekly total
2. **Test Risk Calculation**: Verify risk scores are between 0-100
3. **Test Scenario Simulation**: Verify impact calculations are correct
4. **Test Item Intelligence**: Verify recurring item detection accuracy

## Future Enhancements

1. **ARIMA/Prophet Models**: Integrate advanced time series models
2. **Machine Learning**: Train models on user-specific patterns
3. **Real-time Alerts**: Push notifications for high-risk scenarios
4. **Dashboard Integration**: Real-time visualization of forecasts
5. **Export Reports**: PDF/Excel export of analytics and forecasts

## Support

For issues or questions, refer to the service files:
- `server_b/services/analyticsService.js`
- `server_b/services/forecastingService.js`
- `server_b/services/itemIntelligenceService.js`
- `server_b/services/scenarioSimulationService.js`
- `server_b/services/riskAlertsService.js`
- `server_b/services/budgetIntelligenceService.js`

