<<<<<<< HEAD
# Tradezzz — Indian AI Trading & Portfolio Automation SaaS

Tradezzz is a multi-user Indian stock market (NSE/BSE) trading intelligence, risk management, and portfolio automation platform built on `@agent-native/core`, React Router v8, Tailwind CSS, Drizzle ORM, and PostgreSQL.

## Develop locally

```bash
cp .env.example .env
npm install
npm run dev
```

## Project layout

- `app/`: React 19 UI routes and trading workspace components (`OnboardingView`, `MarketScannerView`, `TradingSignalsView`, `BillingView`)
- `actions/`: Typed `defineAction` operations (`get-market-status`, `get-onboarding-profile`, `save-onboarding-profile`, `list-instruments`, `seed-nse-instruments`, `import-historical-candles`, `analyze-instrument`, `list-signals`, `get-subscription`, `select-subscription-plan`, `pocketbase-auth`, `set-pocketbase-url`)
- `server/`: Nitro server plugins, DB client, Quant/Risk/Decision engines, PocketBase client, and `Asia/Kolkata` market session detector
- `drizzle/`: PostgreSQL schema and SQL migrations
=======
# Tradezzz
Trading Mentor
>>>>>>> d668aaab45e6e7b4c06ab598a8e56be6dd79d563
