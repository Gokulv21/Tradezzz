# Tradezzz — AI Trading Chat for Indian Stocks

Tradezzz is a chat-first trading workspace for Indian markets (NSE/BSE). You talk to one AI trader in plain English: it analyzes NSE stocks with free Yahoo Finance price data and a quantitative strategy engine, then buys and sells them in your paper trading account. Every sell credits the sale value (minus statutory charges) to your virtual cash balance.

The quant rules come from standard quantitative trading practice (trend + momentum + breakout + mean-reversion consensus, risk-based position sizing, ATR stop-loss, out-of-sample backtesting, transaction costs).

## What it does

- **AI Trader chat (`/`)** — ask things like:
  - `analyze RELIANCE`
  - `buy 5 RELIANCE` or `buy TCS worth 10000`
  - `sell all TCS`
  - `what should I buy today?`
  - `show my portfolio`
  - `teach me risk management`
- **Charts & watchlist (`/charts`)** — a TradingView-style chart screen built with the open-source TradingView Lightweight Charts library and free Yahoo Finance data:
  - Candlestick, line and area charts with volume bars, crosshair readout and OHLC legend.
  - Timeframes: 1m, 5m, 15m, 30m, 1H, 1D, 1W.
  - Indicators: SMA 20, EMA 50, Bollinger Bands, RSI 14, MACD and intraday VWAP.
  - Drawing tools: trendline and horizontal price line (stored per chart view).
  - Live auto-refresh every 5 seconds (chart) and 15 seconds (watchlist); pauses when the tab is hidden.
  - Watchlist sidebar with three tabs: India (NSE stocks), Indices (NIFTY 50, BANK NIFTY, SENSEX) and 24/7 (crypto, gold, silver, crude, USD/INR, EUR/USD). Add or remove symbols with the search box; the list is saved in your browser.
  - Symbol search covers NSE/BSE stocks, US stocks, indices, crypto, forex and commodities.
  - **Note:** Yahoo Finance is a free delayed feed, not an exchange real-time feed. NSE/BSE prices update during Indian market hours only. Crypto, forex, gold and crude price 24/7. Tradezzz does not copy or reverse-engineer TradingView's paid feed or tools; it uses TradingView's open-source chart library and free Yahoo data.
- **Live paper portfolio sidebar** — cash, holdings value, total equity, unrealized P&L and open positions update after every trade.
- **Analysis cards** — price sparkline chart, RSI, ADX, EMA20/EMA50, ATR, support/resistance, entry zone, stop-loss and targets.
- **Risk Engine** — every order is checked against per-trade risk, position size, order value and daily-loss limits.
- **More tools** (collapsed under "More tools" in the sidebar): overview, market scanner, trading signals, backtesting, AI mentor, broker connections (read-only OAuth scaffolding), automated trading controls, notifications, billing and admin audit.

## Important: paper money vs real money

Trades in this app use **virtual paper money**. Selling a stock credits the paper account cash balance, not a bank account. Real-money order placement needs a SEBI-compliant broker API (for example Zerodha Kite Connect, Upstox, Angel One SmartAPI or Dhan) with your own API keys, static IP whitelisting and exchange algo approvals. The broker connection screen in "More tools" is the starting point for that; it currently supports read-only OAuth setup and does not place real orders by default.

## Develop locally

```bash
cp .env.example .env
npm install
npm run dev
```

The dev server runs at `http://localhost:8080` (React Router + Nitro, with a local PGlite database at `data/pglite`).

## Project layout

- `app/`: React 19 UI. `app/components/trading/AiTraderChatView.tsx` is the chat home; other views live in `app/components/trading/`.
- `actions/`: typed `defineAction` operations. The main chat action is `ai-trader-chat`; paper orders use `place-paper-order` / `get-paper-portfolio`; data sync uses `sync-yahoo-market-data`; chart data uses `get-market-chart`, `get-market-quotes` and `search-market-symbols`.
- `server/lib/ai-trader.ts`: chat command parser, Yahoo data sync, quant analysis and paper order execution.
- `server/lib/yahoo-chart.ts`: Yahoo chart candles, quotes, symbol resolution and search for the Charts screen.
- `app/components/trading/ChartsView.tsx` and `chart-math.ts`: the chart workspace UI and client-side indicator math (SMA, EMA, RSI, MACD, Bollinger, VWAP).
- `server/lib/quant/`, `decision-engine.ts`, `risk-engine.ts`, `backtest-engine.ts`: deterministic quant and risk engines.
- `drizzle/`: PostgreSQL schema and SQL migrations.
- `.cloud-attachments/`: reference PDFs (one is a scanned book without a text layer).
