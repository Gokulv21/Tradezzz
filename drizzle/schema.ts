import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * User onboarding & trading profile (strictly tenant-isolated via ownerEmail & orgId).
 */
export const userProfiles = pgTable(
  "user_profiles",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull().default(""),
    country: text("country").notNull().default("IN"),
    timezone: text("timezone").notNull().default("Asia/Kolkata"),
    experienceLevel: text("experience_level").notNull().default("BEGINNER"),
    tradingStyle: text("trading_style").notNull().default("SWING"),
    riskTolerance: text("risk_tolerance").notNull().default("MODERATE"),
    capitalAllocatedInr: doublePrecision("capital_allocated_inr")
      .notNull()
      .default(100000),
    maxDailyLossInr: doublePrecision("max_daily_loss_inr")
      .notNull()
      .default(2000),
    preferredSegmentsJson: text("preferred_segments_json")
      .notNull()
      .default('["NSE_EQ","NIFTY50"]'),
    notificationPrefsJson: text("notification_prefs_json")
      .notNull()
      .default('{"inApp":true,"email":true,"telegram":false,"push":false}'),
    // Mode B (USER_CONFIRMED) is mandatory default; Mode C (AUTOMATED) requires separate consent & compliance gates.
    executionMode: text("execution_mode").notNull().default("USER_CONFIRMED"),
    onboardingCompleted: boolean("onboarding_completed")
      .notNull()
      .default(false),
    createdAt: text("created_at").notNull().default(sql`now()`),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("user_profiles_owner_email_idx").on(table.ownerEmail),
  ],
);

/**
 * Independent per-user risk limits (enforced independently of strategies & AI).
 */
export const riskProfiles = pgTable(
  "risk_profiles",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    maxRiskPerTradePct: doublePrecision("max_risk_per_trade_pct")
      .notNull()
      .default(1.0),
    maxDailyLossInr: doublePrecision("max_daily_loss_inr")
      .notNull()
      .default(2000),
    maxPortfolioDrawdownPct: doublePrecision("max_portfolio_drawdown_pct")
      .notNull()
      .default(10.0),
    maxCapitalAllocationPct: doublePrecision("max_capital_allocation_pct")
      .notNull()
      .default(80.0),
    maxPositionSizePct: doublePrecision("max_position_size_pct")
      .notNull()
      .default(15.0),
    maxSimultaneousPositions: integer("max_simultaneous_positions")
      .notNull()
      .default(5),
    maxSectorExposurePct: doublePrecision("max_sector_exposure_pct")
      .notNull()
      .default(30.0),
    maxOrderValueInr: doublePrecision("max_order_value_inr")
      .notNull()
      .default(50000),
    maxOrderFrequencyPerDay: integer("max_order_frequency_per_day")
      .notNull()
      .default(10),
    killSwitchActive: boolean("kill_switch_active").notNull().default(false),
    dailyLockActive: boolean("daily_lock_active").notNull().default(false),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("risk_profiles_owner_email_idx").on(table.ownerEmail),
  ],
);

/**
 * Immutable consent ledger (Terms, Risk Disclosures, Automated Execution).
 */
export const userConsents = pgTable(
  "user_consents",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    consentType: text("consent_type").notNull(),
    version: text("version").notNull(),
    accepted: boolean("accepted").notNull().default(true),
    acceptedAt: text("accepted_at").notNull().default(sql`now()`),
    contextNote: text("context_note").notNull().default(""),
  },
  (table) => [
    index("user_consents_owner_idx").on(table.ownerEmail, table.consentType),
  ],
);

/**
 * Indian market instrument master registry (NSE / BSE cash equity & indices).
 * Reference data; contains no user-specific secrets or fabricated prices.
 */
export const instruments = pgTable(
  "instruments",
  {
    id: text("id").primaryKey(),
    symbol: text("symbol").notNull(),
    exchange: text("exchange").notNull().default("NSE"),
    isin: text("isin").notNull().default(""),
    name: text("name").notNull(),
    segment: text("segment").notNull().default("EQ"),
    sector: text("sector").notNull().default("General"),
    indexMembership: text("index_membership").notNull().default(""),
    tickSize: doublePrecision("tick_size").notNull().default(0.05),
    lotSize: integer("lot_size").notNull().default(1),
    isActive: boolean("is_active").notNull().default(true),
    dataSource: text("data_source").notNull().default("NSE_MASTER_REGISTRY"),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("instruments_exchange_symbol_idx").on(
      table.exchange,
      table.symbol,
    ),
    index("instruments_segment_idx").on(table.segment, table.isActive),
  ],
);

/**
 * Normalized historical OHLCV candles with explicit dataStatus & provenance.
 */
export const historicalCandles = pgTable(
  "historical_candles",
  {
    id: text("id").primaryKey(),
    instrumentId: text("instrument_id").notNull(),
    timeframe: text("timeframe").notNull().default("1d"),
    timestampUtc: text("timestamp_utc").notNull(),
    open: doublePrecision("open").notNull(),
    high: doublePrecision("high").notNull(),
    low: doublePrecision("low").notNull(),
    close: doublePrecision("close").notNull(),
    volume: integer("volume").notNull().default(0),
    dataStatus: text("data_status").notNull().default("HISTORICAL"),
    source: text("source").notNull(),
    fetchedAt: text("fetched_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("candles_instrument_tf_ts_idx").on(
      table.instrumentId,
      table.timeframe,
      table.timestampUtc,
    ),
  ],
);

/**
 * Immutable audit trail for onboarding, consent, risk, and execution mode events.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: text("created_at").notNull().default(sql`now()`),
  },
  (table) => [
    index("audit_logs_owner_created_idx").on(table.ownerEmail, table.createdAt),
  ],
);

/**
 * User subscription & plan entitlements (synced with PocketBase / payment gateway).
 */
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    planCode: text("plan_code").notNull().default("FREE"),
    status: text("status").notNull().default("ACTIVE"),
    billingCycle: text("billing_cycle").notNull().default("MONTHLY"),
    gateway: text("gateway").notNull().default("NONE"),
    gatewaySubscriptionId: text("gateway_subscription_id").notNull().default(""),
    pocketbaseUserId: text("pocketbase_user_id").notNull().default(""),
    currentPeriodEnd: text("current_period_end").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`now()`),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("subscriptions_owner_email_idx").on(table.ownerEmail),
  ],
);

/**
 * Billing & invoice records (immutable payment/plan events).
 */
export const billingRecords = pgTable(
  "billing_records",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    subscriptionId: text("subscription_id").notNull(),
    planCode: text("plan_code").notNull(),
    amountInr: doublePrecision("amount_inr").notNull().default(0),
    currency: text("currency").notNull().default("INR"),
    status: text("status").notNull().default("RECORDED"),
    gatewayRef: text("gateway_ref").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`now()`),
  },
  (table) => [
    index("billing_records_owner_idx").on(table.ownerEmail, table.createdAt),
  ],
);

/**
 * Deterministic, risk-checked trade decisions (BUY / SELL / HOLD / NO_TRADE).
 */
export const signals = pgTable(
  "signals",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    instrumentId: text("instrument_id").notNull(),
    symbol: text("symbol").notNull(),
    exchange: text("exchange").notNull().default("NSE"),
    decision: text("decision").notNull(),
    sellActionType: text("sell_action_type").notNull().default("NONE"),
    strategyName: text("strategy_name").notNull(),
    strategyVersion: text("strategy_version").notNull().default("1.0.0"),
    marketRegime: text("market_regime").notNull().default("SIDEWAYS"),
    currentPrice: doublePrecision("current_price").notNull(),
    entryMin: doublePrecision("entry_min").notNull(),
    entryMax: doublePrecision("entry_max").notNull(),
    stopLoss: doublePrecision("stop_loss").notNull(),
    target1: doublePrecision("target_1").notNull(),
    target2: doublePrecision("target_2").notNull(),
    suggestedQty: integer("suggested_qty").notNull().default(0),
    riskRewardRatio: doublePrecision("risk_reward_ratio").notNull().default(0),
    estimatedChargesInr: doublePrecision("estimated_charges_inr")
      .notNull()
      .default(0),
    indicatorsJson: text("indicators_json").notNull().default("{}"),
    reasonsJson: text("reasons_json").notNull().default("[]"),
    riskWarningsJson: text("risk_warnings_json").notNull().default("[]"),
    dataStatus: text("data_status").notNull().default("HISTORICAL"),
    dataTimestamp: text("data_timestamp").notNull(),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull().default(sql`now()`),
  },
  (table) => [
    index("signals_owner_created_idx").on(table.ownerEmail, table.createdAt),
    index("signals_symbol_idx").on(table.symbol, table.exchange),
  ],
);

/**
 * Historical & walk-forward backtest runs (tenant-isolated).
 */
export const backtests = pgTable(
  "backtests",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    instrumentId: text("instrument_id").notNull(),
    symbol: text("symbol").notNull(),
    exchange: text("exchange").notNull().default("NSE"),
    strategyName: text("strategy_name").notNull(),
    timeframe: text("timeframe").notNull().default("1d"),
    initialCapitalInr: doublePrecision("initial_capital_inr").notNull(),
    finalCapitalInr: doublePrecision("final_capital_inr").notNull(),
    totalReturnPct: doublePrecision("total_return_pct").notNull(),
    cagrPct: doublePrecision("cagr_pct").notNull(),
    winRatePct: doublePrecision("win_rate_pct").notNull(),
    profitFactor: doublePrecision("profit_factor").notNull(),
    avgPnlInr: doublePrecision("avg_pnl_inr").notNull(),
    maxDrawdownPct: doublePrecision("max_drawdown_pct").notNull(),
    sharpeRatio: doublePrecision("sharpe_ratio").notNull(),
    sortinoRatio: doublePrecision("sortino_ratio").notNull(),
    totalTrades: integer("total_trades").notNull().default(0),
    totalChargesInr: doublePrecision("total_charges_inr").notNull().default(0),
    oosReturnPct: doublePrecision("oos_return_pct").notNull().default(0),
    monteCarloP95DdPct: doublePrecision("monte_carlo_p95_dd_pct")
      .notNull()
      .default(0),
    dataStatus: text("data_status").notNull().default("HISTORICAL"),
    reportJson: text("report_json").notNull().default("{}"),
    createdAt: text("created_at").notNull().default(sql`now()`),
  },
  (table) => [
    index("backtests_owner_created_idx").on(table.ownerEmail, table.createdAt),
  ],
);

/**
 * In-app & channel notifications (deduplicated by dedupeKey).
 */
export const notifications = pgTable(
  "tradezzz_notifications",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    category: text("category").notNull().default("SIGNAL"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    symbol: text("symbol").notNull().default(""),
    dataStatus: text("data_status").notNull().default("HISTORICAL"),
    dedupeKey: text("dedupe_key").notNull().default(""),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: text("created_at").notNull().default(sql`now()`),
  },
  (table) => [
    index("tradezzz_notifications_owner_read_idx").on(
      table.ownerEmail,
      table.isRead,
      table.createdAt,
    ),
  ],
);

/**
 * Isolated virtual paper trading account (strictly separate from real broker execution).
 */
export const paperAccounts = pgTable(
  "paper_accounts",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    startingCapitalInr: doublePrecision("starting_capital_inr")
      .notNull()
      .default(100000),
    cashBalanceInr: doublePrecision("cash_balance_inr")
      .notNull()
      .default(100000),
    realizedPnlInr: doublePrecision("realized_pnl_inr").notNull().default(0),
    totalChargesInr: doublePrecision("total_charges_inr").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql`now()`),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("paper_accounts_owner_email_idx").on(table.ownerEmail),
  ],
);

/**
 * Paper trading open positions.
 */
export const paperPositions = pgTable(
  "paper_positions",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    accountId: text("account_id").notNull(),
    instrumentId: text("instrument_id").notNull(),
    symbol: text("symbol").notNull(),
    exchange: text("exchange").notNull().default("NSE"),
    qty: integer("qty").notNull().default(0),
    avgEntryPrice: doublePrecision("avg_entry_price").notNull(),
    stopLoss: doublePrecision("stop_loss").notNull().default(0),
    target1: doublePrecision("target_1").notNull().default(0),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("paper_positions_owner_inst_idx").on(
      table.ownerEmail,
      table.instrumentId,
    ),
  ],
);

/**
 * Paper trading order ledger.
 */
export const paperOrders = pgTable(
  "paper_orders",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    accountId: text("account_id").notNull(),
    instrumentId: text("instrument_id").notNull(),
    symbol: text("symbol").notNull(),
    exchange: text("exchange").notNull().default("NSE"),
    side: text("side").notNull(),
    qty: integer("qty").notNull(),
    fillPrice: doublePrecision("fill_price").notNull(),
    chargesInr: doublePrecision("charges_inr").notNull().default(0),
    realizedPnlInr: doublePrecision("realized_pnl_inr").notNull().default(0),
    dataStatus: text("data_status").notNull().default("HISTORICAL"),
    status: text("status").notNull().default("FILLED"),
    createdAt: text("created_at").notNull().default(sql`now()`),
  },
  (table) => [
    index("paper_orders_owner_created_idx").on(
      table.ownerEmail,
      table.createdAt,
    ),
  ],
);

/**
 * Broker OAuth connections (strictly tenant-isolated; stores opaque tokenRef only, never raw tokens/passwords/PINs).
 */
export const brokerConnections = pgTable(
  "broker_connections",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    brokerCode: text("broker_code").notNull(),
    displayName: text("display_name").notNull(),
    status: text("status").notNull().default("DISCONNECTED"),
    permissionScope: text("permission_scope").notNull().default("READ_ONLY"),
    tokenRef: text("token_ref").notNull().default(""),
    lastSyncAt: text("last_sync_at").notNull().default(""),
    expiresAt: text("expires_at").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`now()`),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("broker_connections_owner_broker_idx").on(
      table.ownerEmail,
      table.brokerCode,
    ),
  ],
);

/**
 * Synced broker holdings (tenant-isolated).
 */
export const portfolioHoldings = pgTable(
  "portfolio_holdings",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    brokerConnectionId: text("broker_connection_id").notNull(),
    symbol: text("symbol").notNull(),
    exchange: text("exchange").notNull().default("NSE"),
    sector: text("sector").notNull().default("General"),
    qty: integer("qty").notNull().default(0),
    avgPrice: doublePrecision("avg_price").notNull(),
    lastPrice: doublePrecision("last_price").notNull(),
    investedInr: doublePrecision("invested_inr").notNull(),
    currentValueInr: doublePrecision("current_value_inr").notNull(),
    unrealizedPnlInr: doublePrecision("unrealized_pnl_inr").notNull(),
    dataStatus: text("data_status").notNull().default("LIVE"),
    syncedAt: text("synced_at").notNull().default(sql`now()`),
  },
  (table) => [
    index("portfolio_holdings_owner_idx").on(table.ownerEmail, table.symbol),
  ],
);

/**
 * Mode B (USER_CONFIRMED) and Mode C (AUTOMATED) execution order ledger with idempotency.
 */
export const executionOrders = pgTable(
  "execution_orders",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    orgId: text("org_id"),
    signalId: text("signal_id").notNull().default(""),
    brokerCode: text("broker_code").notNull().default("NONE"),
    symbol: text("symbol").notNull(),
    exchange: text("exchange").notNull().default("NSE"),
    side: text("side").notNull(),
    qty: integer("qty").notNull(),
    orderPrice: doublePrecision("order_price").notNull(),
    stopLoss: doublePrecision("stop_loss").notNull().default(0),
    target1: doublePrecision("target_1").notNull().default(0),
    executionMode: text("execution_mode").notNull().default("USER_CONFIRMED"),
    idempotencyKey: text("idempotency_key").notNull(),
    brokerOrderId: text("broker_order_id").notNull().default(""),
    status: text("status").notNull().default("BLOCKED_COMPLIANCE"),
    rejectionReason: text("rejection_reason").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`now()`),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("execution_orders_owner_idem_idx").on(
      table.ownerEmail,
      table.idempotencyKey,
    ),
    index("execution_orders_owner_created_idx").on(
      table.ownerEmail,
      table.createdAt,
    ),
  ],
);
