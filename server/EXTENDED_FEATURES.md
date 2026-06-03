# Extended Features Documentation

## Overview

The Financial Analytics & Forecasting System has been extended with four powerful new capabilities:

1. **Anomaly Detection on Item Prices** - Detects unusual price patterns
2. **NLP on Bill Item Notes** - Analyzes item descriptions and notes
3. **Personalized Savings Recommendations** - Tailored savings advice
4. **Confidence Intervals for Predictions** - Statistical uncertainty ranges

## 1. Anomaly Detection Service

### Purpose
Detects unusual price patterns in item purchases that may indicate:
- Pricing errors
- Fraud
- Great deals
- Price spikes/drops

### Methods
- **Z-Score Analysis**: Detects prices that deviate significantly from the mean
- **IQR Method**: Uses interquartile range to identify outliers
- **Hybrid**: Combines both methods for better accuracy

### API Endpoints

#### Detect Item Price Anomalies
```
GET /api/financial-analytics/anomaly/item/:itemName
```

**Query Parameters:**
- `startDate` (required) - Start date (YYYY-MM-DD)
- `endDate` (required) - End date (YYYY-MM-DD)
- `method` (optional) - 'zscore', 'iqr', or 'hybrid' (default: 'zscore')
- `threshold` (optional) - Z-score threshold (default: 2.5)

**Response:**
```json
{
  "success": true,
  "data": {
    "itemName": "Coffee",
    "canDetect": true,
    "statistics": {
      "mean": 4.50,
      "median": 4.25,
      "stdDev": 0.75,
      "min": 3.50,
      "max": 8.00
    },
    "anomalies": [
      {
        "date": "2024-01-15",
        "unitPrice": 8.00,
        "expectedPrice": 4.50,
        "zScore": 4.67,
        "deviationPercent": 77.8,
        "type": "high",
        "severity": "high"
      }
    ],
    "priceSpikes": [...],
    "priceDrops": [...]
  }
}
```

#### Detect All Price Anomalies
```
GET /api/financial-analytics/anomaly/all?startDate=2024-01-01&endDate=2024-01-31
```

#### Detect Pricing Errors
```
GET /api/financial-analytics/anomaly/errors?startDate=2024-01-01&endDate=2024-01-31
```

Returns potential pricing errors with severity levels and recommendations.

## 2. NLP Service

### Purpose
Analyzes bill item descriptions and notes to extract:
- Keywords and patterns
- Merchant identification
- Brand identification
- Sentiment analysis
- Category suggestions

### Features
- **Keyword Extraction**: Identifies common terms in item descriptions
- **Merchant Detection**: Recognizes common merchants (Amazon, Walmart, etc.)
- **Brand Detection**: Identifies product brands
- **Category Suggestion**: Suggests categories based on item text

### API Endpoints

#### Analyze Bill Item Notes
```
GET /api/financial-analytics/nlp/analyze-notes?startDate=2024-01-01&endDate=2024-01-31
```

**Response:**
```json
{
  "success": true,
  "data": {
    "totalItemsAnalyzed": 150,
    "insights": {
      "sentiment": {
        "positive": 45,
        "negative": 12,
        "neutral": 93,
        "dominant": "neutral"
      },
      "topMerchants": [
        { "merchant": "amazon", "frequency": 25 },
        { "merchant": "walmart", "frequency": 18 }
      ],
      "topKeywords": [
        { "keyword": "subscription", "frequency": 12 },
        { "keyword": "premium", "frequency": 8 }
      ]
    },
    "recommendations": [...]
  }
}
```

#### Extract Keywords
```
GET /api/financial-analytics/nlp/keywords?startDate=2024-01-01&endDate=2024-01-31
```

Returns:
- Top keywords by frequency
- Merchant analysis
- Brand analysis

#### Suggest Category
```
POST /api/financial-analytics/nlp/suggest-category
```

**Request Body:**
```json
{
  "itemName": "Starbucks Coffee",
  "description": "Grande Latte"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "suggestedCategory": "food",
    "confidence": 0.85,
    "alternatives": [
      { "category": "entertainment", "confidence": 0.15 }
    ]
  }
}
```

## 3. Personalized Savings Recommendations

### Purpose
Provides tailored savings recommendations based on:
- Spending patterns
- Item-level analysis
- Category trends
- Budget performance
- Cost leakage
- Recurring subscriptions

### Recommendation Types
1. **Cost Leakage** - High-frequency, low-cost items
2. **Category Optimization** - Discretionary spending reduction
3. **Subscription Review** - Recurring subscription management
4. **Price Alerts** - Price spike notifications
5. **Budget Overspend** - Category budget violations
6. **Savings Rate** - Overall savings goal recommendations

### API Endpoints

#### Get Savings Recommendations
```
GET /api/financial-analytics/savings/recommendations?startDate=2024-01-01&endDate=2024-01-31&targetSavingsRate=25&minImpact=20
```

**Query Parameters:**
- `startDate` (required)
- `endDate` (required)
- `targetSavingsRate` (optional, default: 20) - Target savings rate percentage
- `minImpact` (optional, default: 10) - Minimum monthly savings impact in dollars

**Response:**
```json
{
  "success": true,
  "data": {
    "currentSavingsRate": 15.5,
    "targetSavingsRate": 25,
    "recommendations": [
      {
        "type": "cost_leakage",
        "category": "item_reduction",
        "title": "Reduce Coffee purchases",
        "description": "Coffee costs $45.00/month despite low unit price.",
        "impact": {
          "monthlySavings": 13.50,
          "annualSavings": 162.00,
          "confidence": 0.8
        },
        "action": "Consider reducing Coffee purchases by 30%",
        "priority": "high",
        "difficulty": "easy"
      },
      {
        "type": "subscription_review",
        "category": "subscription_management",
        "title": "Review Netflix subscription",
        "description": "Netflix costs $15.99/month (1x per month).",
        "impact": {
          "monthlySavings": 8.00,
          "annualSavings": 96.00,
          "confidence": 0.6
        },
        "action": "Review if Netflix subscription is still needed",
        "priority": "medium",
        "difficulty": "easy"
      }
    ],
    "summary": {
      "totalRecommendations": 12,
      "highPriority": 3,
      "totalPotentialMonthlySavings": 125.50,
      "totalPotentialAnnualSavings": 1506.00
    }
  }
}
```

#### Get Quick Wins
```
GET /api/financial-analytics/savings/quick-wins?startDate=2024-01-01&endDate=2024-01-31
```

Returns easy, high-impact recommendations (difficulty: easy, impact >= $20/month).

## 4. Confidence Intervals

### Purpose
Provides statistical uncertainty ranges for all predictions, showing:
- Lower bound (pessimistic scenario)
- Upper bound (optimistic scenario)
- Range (uncertainty spread)

### Implementation
Confidence intervals are calculated using:
- Historical data variance
- Sample size
- Confidence level (typically 80-90%)
- Statistical methods (t-distribution approximation)

### Enhanced Forecast Responses

All forecast endpoints now include confidence intervals:

#### Weekly Forecast
```json
{
  "forecastType": "week",
  "totalPredictedExpense": 1250.50,
  "confidenceInterval": {
    "lower": 1050.00,
    "upper": 1450.00,
    "range": 400.00
  },
  "dailyBreakdown": [
    {
      "date": "2024-01-15",
      "predictedExpense": 180.25,
      "confidenceInterval": {
        "lower": 150.00,
        "upper": 210.50,
        "range": 60.50
      }
    }
  ]
}
```

#### Monthly Forecast
```json
{
  "forecastType": "month",
  "predictedIncome": {
    "value": 5000.00,
    "confidenceInterval": {
      "lower": 4750.00,
      "upper": 5250.00,
      "range": 500.00
    },
    "confidence": 0.85
  },
  "predictedExpense": {
    "value": 4000.00,
    "confidenceInterval": {
      "lower": 3600.00,
      "upper": 4400.00,
      "range": 800.00
    },
    "confidence": 0.80
  },
  "predictedSavings": {
    "value": 1000.00,
    "confidenceInterval": {
      "lower": 350.00,
      "upper": 1650.00,
      "range": 1300.00
    },
    "confidence": 0.80
  }
}
```

#### Yearly Forecast
Similar structure with confidence intervals for:
- Annual income
- Annual expenses
- Annual savings
- Monthly breakdown (each month has its own interval)

### Interpretation

- **Narrow Range**: High confidence, stable patterns
- **Wide Range**: Lower confidence, volatile patterns
- **Lower Bound**: Worst-case scenario
- **Upper Bound**: Best-case scenario
- **Range**: Uncertainty spread

## Usage Examples

### Example 1: Detect Price Anomaly
```bash
curl -X GET "http://localhost:3000/api/financial-analytics/anomaly/item/Coffee?startDate=2024-01-01&endDate=2024-01-31&method=hybrid" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Example 2: Analyze Item Notes
```bash
curl -X GET "http://localhost:3000/api/financial-analytics/nlp/analyze-notes?startDate=2024-01-01&endDate=2024-01-31" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Example 3: Get Savings Recommendations
```bash
curl -X GET "http://localhost:3000/api/financial-analytics/savings/recommendations?startDate=2024-01-01&endDate=2024-01-31&targetSavingsRate=25" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Example 4: Get Forecast with Confidence Intervals
```bash
curl -X GET "http://localhost:3000/api/financial-analytics/forecast/month" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## Benefits

1. **Anomaly Detection**: Catch pricing errors, identify deals, monitor price changes
2. **NLP Analysis**: Better categorization, merchant insights, keyword trends
3. **Personalized Recommendations**: Actionable, prioritized savings advice
4. **Confidence Intervals**: Understand prediction uncertainty, plan for ranges

## Technical Details

### Anomaly Detection Algorithms
- Z-score uses standard deviation from mean
- IQR uses quartile-based outlier detection
- Price spikes detect sudden increases >20%
- Price drops detect sudden decreases >20%

### NLP Processing
- Keyword extraction with stop word removal
- Pattern matching for merchants and brands
- Simple sentiment analysis (keyword-based)
- Category suggestion using keyword mapping

### Savings Recommendations
- Prioritized by impact and difficulty
- Confidence scores based on data quality
- Grouped by category for easy review
- Quick wins filtered for easy implementation

### Confidence Intervals
- Based on historical variance
- Adjusted for sample size
- Uses t-distribution approximation
- Accounts for aggregation uncertainty

## Future Enhancements

1. **Advanced NLP**: Integration with ML models for better text analysis
2. **Real-time Anomaly Alerts**: Push notifications for price anomalies
3. **ML-based Recommendations**: Learn from user behavior
4. **Monte Carlo Simulations**: More sophisticated confidence intervals

