# Quick Start Guide - Financial Analytics & Forecasting System

## Setup

### 1. Run Migrations

```bash
cd server_b
node migrations/runMigrations.js
```

This will create:
- `forecast_results` table
- `risk_scores` table
- Add `category_id` and `item_date` to `bill_items` table

### 2. Verify Installation

Check that the routes are registered:
```bash
# Start the server and check logs
# You should see: "✅ /api/financial-analytics routes registered"
```

## Quick Examples

### Get Weekly Forecast

```bash
curl -X GET "http://localhost:3000/api/financial-analytics/forecast/week?startDate=2024-01-15" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Get Analytics Summary

```bash
curl -X GET "http://localhost:3000/api/financial-analytics/analytics/summary?startDate=2023-10-01&endDate=2024-01-31" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Calculate Risk Score

```bash
curl -X GET "http://localhost:3000/api/financial-analytics/risk/score" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Simulate Income Decrease

```bash
curl -X POST "http://localhost:3000/api/financial-analytics/simulation/income-change" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "incomeChangePercent": -15,
    "startDate": "2024-02-01",
    "endDate": "2024-02-29"
  }'
```

### Get Budget Recommendations

```bash
curl -X GET "http://localhost:3000/api/financial-analytics/budget/recommendations?targetSavingsRate=25" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## Key Endpoints

### Analytics
- `GET /api/financial-analytics/analytics/summary` - Comprehensive analytics
- `GET /api/financial-analytics/analytics/cash-flow` - Cash flow analysis
- `GET /api/financial-analytics/analytics/category-trends` - Category trends
- `GET /api/financial-analytics/analytics/items` - Item-level analysis
- `GET /api/financial-analytics/analytics/cost-leakage` - Cost leakage detection

### Forecasting
- `GET /api/financial-analytics/forecast/week` - Weekly forecast
- `GET /api/financial-analytics/forecast/month` - Monthly forecast
- `GET /api/financial-analytics/forecast/year` - Yearly forecast
- `GET /api/financial-analytics/forecast/item/:itemName` - Item forecast

### Intelligence
- `GET /api/financial-analytics/intelligence/items` - Item intelligence
- `GET /api/financial-analytics/intelligence/recurring-items` - Recurring items
- `GET /api/financial-analytics/intelligence/predict-purchase/:itemName` - Purchase prediction
- `GET /api/financial-analytics/intelligence/price-tracking/:itemName` - Price tracking

### Simulation
- `POST /api/financial-analytics/simulation/income-change` - Income simulation
- `POST /api/financial-analytics/simulation/item-price` - Price increase simulation
- `POST /api/financial-analytics/simulation/item-removal` - Item removal simulation
- `POST /api/financial-analytics/simulation/multiple` - Multiple scenarios

### Risk & Alerts
- `GET /api/financial-analytics/risk/score` - Risk score
- `GET /api/financial-analytics/risk/alerts` - Active alerts
- `GET /api/financial-analytics/risk/history` - Risk history

### Budget Intelligence
- `GET /api/financial-analytics/budget/recommendations` - Budget recommendations
- `GET /api/financial-analytics/budget/item-caps` - Item-level caps
- `GET /api/financial-analytics/budget/predict-failure/:budgetId` - Budget failure prediction

## Data Requirements

For best results, ensure you have:
- **At least 3 months** of transaction data for monthly forecasts
- **At least 1 year** of data for yearly forecasts
- **Bill items** with item names for item-level intelligence
- **Multiple transactions per category** for category trends

## Next Steps

1. Review the full documentation: `FINANCIAL_ANALYTICS_SYSTEM.md`
2. Test the endpoints with your data
3. Integrate with your frontend dashboard
4. Customize forecasting methods if needed

