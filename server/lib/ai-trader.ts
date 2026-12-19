import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "../db.js";
import { generateTradeDecision } from "./decision-engine.js";
import { getIndianMarketStatus } from "./market-session.js";
import { CORE_INDIAN_INSTRUMENTS } from "./nse-instruments-seed.js";
import { executePaperOrder } from "./paper-order-service.js";
import { computeIndicatorSnapshot } from "./quant/indicators.js";
import type { CandleDataStatus, OhlcvCandle } from "./quant/types.js";
import {
  evaluatePreTradeRisk,
  type RiskProfileLimits,
} from "./risk-engine.js";
import { fetchYahooCandles } from "./yahoo-market-data.js";

const TIMEFRAME = "1d" as const;
const MAX_CANDLES = 250;

const STOPWORDS = new Set([
  "BUY", "SELL", "ANALYZE", "ANALYSE", "CHECK", "REVIEW", "PORTFOLIO", "BALANCE",
  "STOCKS", "STOCK", "STOCKS", "SHARES", "SHARE", "ALL", "THE", "AND", "FOR",
  "OF", "IN", "ON", "TO", "IS", "IT", "AT", "PRICE", "WHAT", "SHOULD", "TODAY",
  "HELP", "HELLO", "HEY", "HI", "CAN", "YOU", "ME", "SHOW", "MARKET", "TRADE",
  "TRADING", "INVEST", "WORTH", "RS", "INR", "NSE", "BSE", "INDIA", "INDIAN",
  "PLEASE", "TEACH", "LEARN", "HOW", "RISK", "STOP", "LOSS", "TARGET", "GOOD",
  "BEST", "SCAN", "SYNC", "REFRESH", "VIEW", "CHART", "GRAPH", "QUOTE",
  "HOLDINGS", "POSITION", "POSITIONS", "PROFIT", "MONEY", "ACCOUNT", "CASH",
  "USE", "WITH", "FROM", "THAT", "THIS", "ARE", "DO", "DOES", "ABOUT", "TELL",
  "GIVE", "KANGU", "VAANGU", "VANGU", "VITRU", "VIRRU", "BEED", "EXIT", "CLOSE",
  "PURCHASE", "UP", "DOWN", "ONCE", "NOW", "MY", "YOUR", "PAPER", "TRADEZZZ",
]);

export interface TraderPortfolioView {
  accountExists: boolean;
  startingCapitalInr: number;
  cashBalanceInr: number;
  holdingsValueInr: number;
  totalEquityInr: number;
  realizedPnlInr: number;
  unrealizedPnlInr: number;
  totalChargesInr: number;
  totalReturnPct: number;
  positions: Array<{
    symbol: string;
    qty: number;
    avgEntryPrice: number;
    markPrice: number;
    dataStatus: string;
    unrealizedPnlInr: number;
  }>;
}

export interface TraderAnalysisView {
  symbol: string;
  name: string;
  exchange: string;
  currentPrice: number;
  dataStatus: string;
  dataTimestamp: string;
  decision: string;
  marketRegime: string;
  strategyName: string;
  entryMin: number;
  entryMax: number;
  stopLoss: number;
  target1: number;
  target2: number;
  suggestedQty: number;
  riskRewardRatio: number;
  indicators: Record<string, number>;
  support: number;
  resistance: number;
  reasons: string[];
  riskWarnings: string[];
  candles: Array<{ t: string; c: number }>;
}

export interface TraderTradeView {
  symbol: string;
  side: "BUY" | "SELL";
  qty: number;
  fillPrice: number;
  orderValueInr: number;
  chargesInr: number;
  realizedPnlInr: number;
  cashDeltaInr: number;
  cashBalanceInr: number;
}

export type TraderIntent =
  | "BUY"
  | "SELL"
  | "ANALYZE"
  | "PORTFOLIO"
  | "SCAN"
  | "SYNC"
  | "LESSON"
  | "HELP";

export interface TraderChatResult {
  reply: string;
  intent: TraderIntent;
  symbol?: string | undefined;
  trade?: TraderTradeView | undefined;
  analysis?: TraderAnalysisView | undefined;
  portfolio: TraderPortfolioView;
  suggestions: string[];
}

type InstrumentRow = typeof schema.instruments.$inferSelect;
type ExtraRiskLimits = RiskProfileLimits;

function emptyPortfolio(): TraderPortfolioView {
  return {
    accountExists: false,
    startingCapitalInr: 0,
    cashBalanceInr: 0,
    holdingsValueInr: 0,
    totalEquityInr: 0,
    realizedPnlInr: 0,
    unrealizedPnlInr: 0,
    totalChargesInr: 0,
    totalReturnPct: 0,
    positions: [],
  };
}

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function inr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function parseQty(message: string): { qty?: number; all: boolean } {
  const lower = message.toLowerCase();
  const all = /\b(all|everything|full|entire|whole)\b/.test(lower);
  const amountMatch = lower.match(
    /(?:worth|for|of|₹|rs\.?|inr)\s*₹?\s*([\d,]+(?:\.\d+)?)/,
  );
  const direct = lower.match(/\b(\d{1,6})\b/);
  if (amountMatch && !direct) {
    return { qty: Math.floor(Number(amountMatch[1]!.replace(/,/g, ""))), all };
  }
  if (direct) {
    return { qty: Math.floor(Number(direct[1])), all };
  }
  if (amountMatch) {
    return { qty: Math.floor(Number(amountMatch[1]!.replace(/,/g, ""))), all };
  }
  return { all };
}

function parseIntent(message: string): TraderIntent {
  const m = message.trim().toLowerCase();
  const isGreeting =
    /^(hi|hello|hey|help|start|menu)\b/.test(m) ||
    /\b(what can you do|how do you work|what do you do)\b/.test(m);
  if (isGreeting) return "HELP";

  if (
    /\b(what should i buy|what to buy|what should i sell|top picks?|best stocks?|opportunit|scan|suggest .*(stock|trade|buy)|find .*(stock|trade)|market idea|any buys?)\b/.test(
      m,
    )
  ) {
    return "SCAN";
  }

  if (
    /\b(teach|learn|how to trade|how do i trade|explain|what is a?|what are|rule|risk management|stop loss|position siz|rsi|indicator|strategy basics|diversif)\b/.test(
      m,
    ) &&
    !/\b(buy|sell)\s+\d/.test(m)
  ) {
    return "LESSON";
  }

  if (/^(buy|purchase|kangu|vaangu|vangu)\b/.test(m)) return "BUY";
  if (/^(sell|exit|close|vitru|virru|beed)\b/.test(m)) return "SELL";

  if (
    /\bshould i (buy|sell|invest)\b|\banaly[sz]e\b|\bwhat do you think\b|\breview\b|\bcheck\b|\bview\b|\bchart\b|\bgraph\b|\bquote\b|\bprice of\b|\bdetails\b|\btell me about\b|\bwhat about\b/.test(
      m,
    )
  ) {
    return "ANALYZE";
  }

  if (
    /\b(portfolio|balance|cash|holdings?|positions?|my stocks|my money|pnl|profit|loss|account)\b/.test(
      m,
    )
  ) {
    return "PORTFOLIO";
  }

  if (/\b(sync|refresh|update.*price|fetch.*price|latest price)\b/.test(m)) {
    return "SYNC";
  }

  return "HELP";
}

function extractTickerCandidate(message: string): string | null {
  const tokens = message.match(/[A-Za-z][A-Za-z0-9&]{1,14}/g) ?? [];
  for (const raw of tokens) {
    const token = raw.toUpperCase();
    if (STOPWORDS.has(token)) continue;
    return token;
  }
  return null;
}

async function ensureInstrumentsSeeded(): Promise<void> {
  const db = getDb();
  const existing = await db
    .select({ id: schema.instruments.id })
    .from(schema.instruments)
    .where(
      and(
        eq(schema.instruments.isActive, true),
        eq(schema.instruments.segment, "EQ"),
      ),
    )
    .limit(1);
  if (existing.length > 0) return;

  const now = new Date().toISOString();
  for (const item of CORE_INDIAN_INSTRUMENTS) {
    await db
      .insert(schema.instruments)
      .values({
        id: crypto.randomUUID(),
        symbol: item.symbol,
        exchange: item.exchange,
        isin: item.isin,
        name: item.name,
        segment: item.segment,
        sector: item.sector,
        indexMembership: item.indexMembership,
        tickSize: item.tickSize,
        lotSize: item.lotSize,
        isActive: true,
        dataSource: "NSE_MASTER_REGISTRY",
        updatedAt: now,
      })
      .onConflictDoNothing();
  }
}

async function resolveInstrument(
  message: string,
  intent: TraderIntent,
): Promise<InstrumentRow | null> {
  await ensureInstrumentsSeeded();
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.instruments)
    .where(eq(schema.instruments.isActive, true))
    .limit(300);

  const upper = message.toUpperCase();
  const bySymbolLongest = [...rows].sort(
    (a, b) => b.symbol.length - a.symbol.length,
  );
  for (const inst of bySymbolLongest) {
    const sym = inst.symbol.toUpperCase();
    const pattern = new RegExp(
      `(^|[^A-Z0-9])${escapeRegex(sym)}([^A-Z0-9]|$)`,
    );
    if (pattern.test(upper)) return inst;
  }

  const lower = message.toLowerCase();
  const words = lower.split(/[^a-z]+/).filter((w) => w.length >= 4);
  for (const word of words.sort((a, b) => b.length - a.length)) {
    if (STOPWORDS.has(word.toUpperCase())) continue;
    const match = rows.find((inst) =>
      inst.name.toLowerCase().includes(word),
    );
    if (match) return match;
  }

  if (intent !== "BUY" && intent !== "SELL" && intent !== "ANALYZE") {
    return null;
  }

  const candidate = extractTickerCandidate(message);
  if (!candidate) return null;

  const now = new Date().toISOString();
  await db
    .insert(schema.instruments)
    .values({
      id: crypto.randomUUID(),
      symbol: candidate,
      exchange: "NSE",
      isin: "",
      name: candidate,
      segment: "EQ",
      sector: "General",
      indexMembership: "",
      tickSize: 0.05,
      lotSize: 1,
      isActive: true,
      dataSource: "YAHOO_DYNAMIC",
      updatedAt: now,
    })
    .onConflictDoNothing();

  const [created] = await db
    .select()
    .from(schema.instruments)
    .where(
      and(
        eq(schema.instruments.exchange, "NSE"),
        eq(schema.instruments.symbol, candidate),
      ),
    )
    .limit(1);
  return created ?? null;
}

async function syncInstrumentCandles(
  instrument: InstrumentRow,
): Promise<{ ok: boolean; inserted: number; error?: string }> {
  const db = getDb();
  try {
    const { candles } = await fetchYahooCandles({
      symbol: instrument.symbol,
      exchange: instrument.exchange,
      timeframe: TIMEFRAME,
    });
    if (candles.length === 0) {
      return { ok: false, inserted: 0, error: "No candles returned" };
    }
    const existingRows = await db
      .select({ ts: schema.historicalCandles.timestampUtc })
      .from(schema.historicalCandles)
      .where(
        and(
          eq(schema.historicalCandles.instrumentId, instrument.id),
          eq(schema.historicalCandles.timeframe, TIMEFRAME),
        ),
      );
    const seen = new Set(existingRows.map((r) => r.ts));
    const now = new Date().toISOString();
    const newRows = candles
      .filter((c) => !seen.has(c.timestampUtc))
      .map((c) => ({
        id: crypto.randomUUID(),
        instrumentId: instrument.id,
        timeframe: TIMEFRAME,
        timestampUtc: c.timestampUtc,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
        dataStatus: "DELAYED" as const,
        source: "YAHOO_FINANCE",
        createdAt: now,
        fetchedAt: now,
      }));
    for (let i = 0; i < newRows.length; i += 100) {
      await db
        .insert(schema.historicalCandles)
        .values(newRows.slice(i, i + 100))
        .onConflictDoNothing();
    }
    return { ok: true, inserted: newRows.length };
  } catch (err) {
    return {
      ok: false,
      inserted: 0,
      error: err instanceof Error ? err.message : "Yahoo fetch failed",
    };
  }
}

async function loadCandles(
  instrumentId: string,
): Promise<Array<typeof schema.historicalCandles.$inferSelect>> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.historicalCandles)
    .where(
      and(
        eq(schema.historicalCandles.instrumentId, instrumentId),
        eq(schema.historicalCandles.timeframe, TIMEFRAME),
      ),
    )
    .orderBy(desc(schema.historicalCandles.timestampUtc))
    .limit(MAX_CANDLES);
  rows.reverse();
  return rows;
}

function toOhlcv(
  rows: Array<typeof schema.historicalCandles.$inferSelect>,
): OhlcvCandle[] {
  return rows.map((c) => ({
    timestampUtc: c.timestampUtc,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
  }));
}

function riskLimitsFor(
  capital: number,
  riskProfile: typeof schema.riskProfiles.$inferSelect | null,
): ExtraRiskLimits {
  return {
    capitalAllocatedInr: Math.max(10000, capital),
    maxRiskPerTradePct: riskProfile?.maxRiskPerTradePct ?? 2.0,
    maxDailyLossInr: riskProfile?.maxDailyLossInr ?? 5000,
    maxPositionSizePct: riskProfile?.maxPositionSizePct ?? 25.0,
    maxOrderValueInr: riskProfile?.maxOrderValueInr ?? 100000,
    maxSimultaneousPositions: riskProfile?.maxSimultaneousPositions ?? 5,
    killSwitchActive: riskProfile?.killSwitchActive ?? false,
    dailyLockActive: riskProfile?.dailyLockActive ?? false,
  };
}

async function ensureAccount(
  ownerEmail: string,
  orgId: string | undefined,
): Promise<{
  account: typeof schema.paperAccounts.$inferSelect;
  created: boolean;
}> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(schema.paperAccounts)
    .where(eq(schema.paperAccounts.ownerEmail, ownerEmail))
    .limit(1);
  if (existing) return { account: existing, created: false };

  const [profile] = await db
    .select()
    .from(schema.userProfiles)
    .where(eq(schema.userProfiles.ownerEmail, ownerEmail))
    .limit(1);
  const starting = Math.min(
    10000000,
    Math.max(10000, profile?.capitalAllocatedInr ?? 100000),
  );
  const now = new Date().toISOString();
  const [created] = await db
    .insert(schema.paperAccounts)
    .values({
      id: crypto.randomUUID(),
      ownerEmail,
      orgId,
      startingCapitalInr: starting,
      cashBalanceInr: starting,
      realizedPnlInr: 0,
      totalChargesInr: 0,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return { account: created!, created: true };
}

async function buildPortfolio(
  ownerEmail: string,
): Promise<TraderPortfolioView> {
  const db = getDb();
  const [account] = await db
    .select()
    .from(schema.paperAccounts)
    .where(eq(schema.paperAccounts.ownerEmail, ownerEmail))
    .limit(1);
  if (!account) return emptyPortfolio();

  const rawPositions = await db
    .select()
    .from(schema.paperPositions)
    .where(eq(schema.paperPositions.ownerEmail, ownerEmail))
    .limit(100);

  let holdingsValue = 0;
  let unrealized = 0;
  const positions: TraderPortfolioView["positions"] = [];
  for (const pos of rawPositions) {
    if (pos.qty <= 0) continue;
    const [candle] = await db
      .select()
      .from(schema.historicalCandles)
      .where(
        and(
          eq(schema.historicalCandles.instrumentId, pos.instrumentId),
          eq(schema.historicalCandles.timeframe, TIMEFRAME),
        ),
      )
      .orderBy(desc(schema.historicalCandles.timestampUtc))
      .limit(1);
    const markPrice = candle?.close ?? pos.avgEntryPrice;
    const uPnl = Number(((markPrice - pos.avgEntryPrice) * pos.qty).toFixed(2));
    unrealized += uPnl;
    holdingsValue += markPrice * pos.qty;
    positions.push({
      symbol: pos.symbol,
      qty: pos.qty,
      avgEntryPrice: pos.avgEntryPrice,
      markPrice,
      dataStatus: candle?.dataStatus ?? "UNAVAILABLE",
      unrealizedPnlInr: uPnl,
    });
  }

  const totalEquity = account.cashBalanceInr + holdingsValue;
  const totalReturnPct =
    account.startingCapitalInr > 0
      ? ((totalEquity - account.startingCapitalInr) /
          account.startingCapitalInr) *
        100
      : 0;

  return {
    accountExists: true,
    startingCapitalInr: account.startingCapitalInr,
    cashBalanceInr: Number(account.cashBalanceInr.toFixed(2)),
    holdingsValueInr: Number(holdingsValue.toFixed(2)),
    totalEquityInr: Number(totalEquity.toFixed(2)),
    realizedPnlInr: Number(account.realizedPnlInr.toFixed(2)),
    unrealizedPnlInr: Number(unrealized.toFixed(2)),
    totalChargesInr: Number(account.totalChargesInr.toFixed(2)),
    totalReturnPct: Number(totalReturnPct.toFixed(2)),
    positions: positions.sort((a, b) => b.unrealizedPnlInr - a.unrealizedPnlInr),
  };
}

async function buildAnalysis(
  instrument: InstrumentRow,
  candleRows: Array<typeof schema.historicalCandles.$inferSelect>,
  limits: ExtraRiskLimits,
): Promise<TraderAnalysisView | null> {
  if (candleRows.length === 0) return null;
  const ohlcv = toOhlcv(candleRows);
  const latest = candleRows[candleRows.length - 1]!;
  const dataStatus = latest.dataStatus as CandleDataStatus;
  const decision = generateTradeDecision({
    symbol: instrument.symbol,
    exchange: instrument.exchange,
    tickSize: instrument.tickSize,
    lotSize: instrument.lotSize,
    candles: ohlcv,
    dataStatus,
    riskLimits: limits,
  });
  const indicators = computeIndicatorSnapshot(ohlcv);

  const recent = candleRows.slice(-20);
  const support = Math.min(...recent.map((c) => c.low));
  const resistance = Math.max(...recent.map((c) => c.high));

  const indicatorMap: Record<string, number> = {};
  if (indicators) {
    indicatorMap.ema20 = Number(indicators.ema20.toFixed(2));
    indicatorMap.ema50 = Number(indicators.ema50.toFixed(2));
    indicatorMap.rsi14 = Number(indicators.rsi14.toFixed(2));
    indicatorMap.adx14 = Number(indicators.adx14.toFixed(2));
    indicatorMap.atr14 = Number(indicators.atr14.toFixed(2));
    indicatorMap.roc10 = Number(indicators.roc10.toFixed(2));
    indicatorMap.relativeVolume = Number(indicators.relativeVolume.toFixed(2));
    indicatorMap.bollingerUpper = Number(indicators.bollingerUpper.toFixed(2));
    indicatorMap.bollingerLower = Number(indicators.bollingerLower.toFixed(2));
    indicatorMap.donchianHigh20 = Number(indicators.donchianHigh20.toFixed(2));
    indicatorMap.donchianLow20 = Number(indicators.donchianLow20.toFixed(2));
  }

  return {
    symbol: instrument.symbol,
    name: instrument.name,
    exchange: instrument.exchange,
    currentPrice: Number(latest.close.toFixed(2)),
    dataStatus,
    dataTimestamp: latest.timestampUtc,
    decision: decision.decision,
    marketRegime: decision.marketRegime,
    strategyName: decision.strategyName,
    entryMin: decision.entryMin,
    entryMax: decision.entryMax,
    stopLoss: decision.stopLoss,
    target1: decision.target1,
    target2: decision.target2,
    suggestedQty: decision.suggestedQty,
    riskRewardRatio: decision.riskRewardRatio,
    indicators: indicatorMap,
    support: Number(support.toFixed(2)),
    resistance: Number(resistance.toFixed(2)),
    reasons: decision.reasons,
    riskWarnings: decision.riskWarnings,
    candles: candleRows.slice(-60).map((c) => ({
      t: c.timestampUtc.slice(0, 10),
      c: Number(c.close.toFixed(2)),
    })),
  };
}

function describeAnalysis(a: TraderAnalysisView): string {
  const lines: string[] = [];
  const priceDate = a.dataTimestamp.slice(0, 10);
  lines.push(
    `${a.symbol} (${a.name}) is at ${inr(a.currentPrice)} on ${a.exchange}. Last daily candle: ${priceDate} (${a.dataStatus} data from Yahoo Finance).`,
  );
  if (a.decision === "BUY") {
    lines.push(
      `Quant verdict: BUY. Regime: ${a.marketRegime}. Entry zone ${inr(a.entryMin)}–${inr(a.entryMax)}, stop-loss ${inr(a.stopLoss)}, Target 1 ${inr(a.target1)}, Target 2 ${inr(a.target2)}.`,
    );
  } else if (a.decision === "SELL") {
    lines.push(
      `Quant verdict: SELL / bearish. Regime: ${a.marketRegime}. Stop-loss ${inr(a.stopLoss)}, target ${inr(a.target1)}.`,
    );
  } else if (a.decision === "HOLD") {
    lines.push(
      `Quant verdict: HOLD. Regime: ${a.marketRegime}. Two or more strategy signals do not agree yet, so no trade is suggested now.`,
    );
  } else {
    lines.push(
      `Quant verdict: NO TRADE. ${a.riskWarnings[0] ?? a.reasons[0] ?? "Risk or data filter active."}`,
    );
  }
  const i = a.indicators;
  if (i.rsi14 !== undefined) {
    const rsiState =
      i.rsi14 > 70
        ? "overbought"
        : i.rsi14 < 30
          ? "oversold"
          : i.rsi14 >= 55
            ? "bullish momentum"
            : i.rsi14 <= 45
              ? "weak momentum"
              : "neutral";
    const ema20 = i.ema20 ?? 0;
    const ema50 = i.ema50 ?? 0;
    lines.push(
      `Trend: EMA20 ${ema20} vs EMA50 ${ema50} (${ema20 >= ema50 ? "upward" : "downward"}), ADX ${i.adx14}, RSI ${i.rsi14} (${rsiState}), ATR ${i.atr14}. Support ${inr(a.support)}, resistance ${inr(a.resistance)}.`,
    );
  } else {
    lines.push(
      `Not enough candles yet for full indicators (need 50 daily candles). Support ${inr(a.support)}, resistance ${inr(a.resistance)}.`,
    );
  }
  if (a.reasons.length > 0) {
    lines.push(`Reasons: ${a.reasons.slice(0, 2).join("; ")}.`);
  }
  if (a.riskWarnings.length > 0 && a.decision !== "NO_TRADE") {
    lines.push(`Watch: ${a.riskWarnings.slice(0, 2).join(" ")}`);
  }
  lines.push("This is analysis from historical data, not a guarantee of profit.");
  return lines.join("\n");
}

async function syncLimited(
  instruments: InstrumentRow[],
  concurrency = 4,
): Promise<{ ok: number; candles: number }> {
  let ok = 0;
  let candles = 0;
  for (let i = 0; i < instruments.length; i += concurrency) {
    const batch = instruments.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map((inst) => syncInstrumentCandles(inst)),
    );
    for (const r of results) {
      if (r.ok) ok += 1;
      candles += r.inserted;
    }
  }
  return { ok, candles };
}

const LESSONS: Array<{
  match: RegExp;
  title: string;
  body: string;
}> = [
  {
    match: /risk|position siz|how much|money management|stop/,
    title: "Lesson 1: Risk first, profit second",
    body: "Risk at most 1–2% of your capital on one trade. Use this sizing rule: quantity = (capital × risk%) ÷ (entry price − stop-loss price). Place the stop-loss about 1.5 × ATR below entry. A single loss must never hurt your whole account. The risk engine checks this on every order.",
  },
  {
    match: /trend|ema|moving average/,
    title: "Lesson 2: Trade with the trend (EMA + ADX)",
    body: "When the 20-day average price (EMA20) is above the 50-day average (EMA50) and the price is above EMA20, the trend is up. ADX above 20 shows the trend is strong. Trend-following works because price moves in persistent runs, but it gives small losses when the trend changes. Always use a stop-loss.",
  },
  {
    match: /momentum|rsi/,
    title: "Lesson 3: Momentum with RSI and volume",
    body: "RSI between 55 and 72 with a rising 10-day rate of change and above-average volume shows healthy buying momentum. RSI above 70 is overbought: do not chase. RSI below 30 is oversold. Momentum strategies buy strength and avoid weak stocks; they fail in choppy sideways markets.",
  },
  {
    match: /mean reversion|bollinger|oversold|overbought|revert/,
    title: "Lesson 4: Mean reversion (Bollinger + RSI)",
    body: "Price usually returns toward its 20-day average after a big move. When price touches the lower Bollinger band and RSI is below 32, a bounce is possible. When price touches the upper band and RSI is above 74, a pullback is possible. Mean reversion fails in strong trends, so wait for confirmation and keep a stop.",
  },
  {
    match: /breakout|donchian|volume/,
    title: "Lesson 5: Breakouts need volume",
    body: "A close above the highest high of the last 20 days, with volume at least 1.3 times the average, shows a real breakout. Without volume, breakouts often fail (false breakout). Use the breakout level as your reference and the ATR stop below it to cap risk.",
  },
  {
    match: /cost|charge|commission|tax|stt|stamp|slippage/,
    title: "Lesson 6: Costs eat small profits",
    body: "Every NSE delivery trade pays STT, exchange fees, SEBI fees, stamp duty, GST and brokerage, plus slippage between the expected and filled price. Small, frequent trades lose more to costs. Target moves bigger than costs (at least 1.5× the total cost) and do not overtrade.",
  },
  {
    match: /backtest|overfit|out.of.sample|validat|test/,
    title: "Lesson 7: Test before you trust a strategy",
    body: "A strategy can look great on past data only because it was tuned to that data (overfitting). Test on unseen data (out-of-sample), include transaction costs, and check win rate, profit factor, maximum drawdown and Sharpe ratio. If a strategy works only on one stock or one period, be careful.",
  },
  {
    match: /diversif|portfolio|correlat|allocation/,
    title: "Lesson 8: Spread your money",
    body: "Do not put all your capital into one stock or one sector. Spread it across a few shares (the risk engine allows up to 5 open positions by default), limit each position to 15–25% of capital, and keep cash so you can act on new opportunities.",
  },
];

function buildLessonReply(message: string): string {
  const lower = message.toLowerCase();
  const lesson = LESSONS.find((l) => l.match.test(lower));
  if (lesson) {
    return `${lesson.title}\n${lesson.body}\n\nSource: Quantitative Trading (Guo, Lai, Shek, Wong) and classic risk-management practice. This is education, not personal investment advice.`;
  }
  return [
    "How to trade with a simple, rules-based process:",
    "1. Pick liquid NSE stocks and use daily candles.",
    "2. Check the trend (EMA20 vs EMA50) and strength (ADX).",
    "3. Use RSI and volume to confirm the move.",
    "4. Risk only 1–2% of capital per trade and always set a stop-loss.",
    "5. Include charges and slippage, and test your idea on history first.",
    "Ask me about 'risk management', 'momentum', 'mean reversion', 'breakout', 'costs' or 'backtesting' for details.",
  ].join("\n");
}

export async function handleTraderChat(params: {
  ownerEmail: string;
  orgId: string | undefined;
  message: string;
}): Promise<TraderChatResult> {
  const { ownerEmail, orgId, message } = params;
  const db = getDb();
  const market = getIndianMarketStatus(new Date(), "DELAYED");
  const intent = parseIntent(message);

  await ensureAccount(ownerEmail, orgId);

  const [riskProfile] = await db
    .select()
    .from(schema.riskProfiles)
    .where(eq(schema.riskProfiles.ownerEmail, ownerEmail))
    .limit(1);

  const freshPortfolio = async () => buildPortfolio(ownerEmail);

  // Help / greeting
  if (intent === "HELP") {
    const portfolio = await freshPortfolio();
    return {
      intent,
      reply: [
        "Hi! I am your Tradezzz AI trader. I use free Yahoo Finance NSE prices and my quant engine to analyze stocks, then buy or sell them in your paper account.",
        "Try:",
        "• \"analyze RELIANCE\"",
        "• \"buy 5 RELIANCE\" or \"buy TCS worth 10000\"",
        "• \"sell all TCS\"",
        "• \"what should I buy today?\"",
        "• \"show my portfolio\"",
        "• \"teach me risk management\"",
        `Market status: ${market.sessionLabel} (${market.istTime} IST). Cash: ${inr(portfolio.cashBalanceInr)}.`,
      ].join("\n"),
      portfolio,
      suggestions: [
        "Analyze RELIANCE",
        "Buy 5 RELIANCE",
        "What should I buy today?",
        "Show my portfolio",
      ],
    };
  }

  if (intent === "LESSON") {
    return {
      intent,
      reply: buildLessonReply(message),
      portfolio: await freshPortfolio(),
      suggestions: [
        "Teach me position sizing",
        "What is momentum?",
        "Analyze RELIANCE",
      ],
    };
  }

  if (intent === "PORTFOLIO") {
    const portfolio = await freshPortfolio();
    const lines: string[] = [];
    lines.push(
      `Paper account: total equity ${inr(portfolio.totalEquityInr)} = cash ${inr(portfolio.cashBalanceInr)} + holdings ${inr(portfolio.holdingsValueInr)}.`,
    );
    lines.push(
      `Started with ${inr(portfolio.startingCapitalInr)}. Return: ${portfolio.totalReturnPct >= 0 ? "+" : ""}${portfolio.totalReturnPct}%. Realized P&L: ${inr(portfolio.realizedPnlInr)}. Unrealized P&L: ${inr(portfolio.unrealizedPnlInr)}.`,
    );
    if (portfolio.positions.length === 0) {
      lines.push("You have no open positions yet.");
    } else {
      lines.push("Your holdings:");
      for (const p of portfolio.positions) {
        lines.push(
          `• ${p.symbol}: ${p.qty} shares bought at ${inr(p.avgEntryPrice)}, now ${inr(p.markPrice)} (${p.unrealizedPnlInr >= 0 ? "+" : ""}${inr(p.unrealizedPnlInr)})`,
        );
      }
    }
    return {
      intent,
      reply: lines.join("\n"),
      portfolio,
      suggestions: [
        "What should I buy today?",
        "Analyze RELIANCE",
        "Teach me risk management",
      ],
    };
  }

  if (intent === "SYNC") {
    const instruments = await db
      .select()
      .from(schema.instruments)
      .where(
        and(
          eq(schema.instruments.isActive, true),
          eq(schema.instruments.segment, "EQ"),
        ),
      )
      .limit(8);
    const result = await syncLimited(instruments, 4);
    const portfolio = await freshPortfolio();
    return {
      intent,
      reply: `Synced ${result.ok} NSE stocks from Yahoo Finance (${result.candles} new daily candles stored). ${market.sessionLabel} (${market.istTime} IST).`,
      portfolio,
      suggestions: ["What should I buy today?", "Show my portfolio"],
    };
  }

  if (intent === "SCAN") {
    await ensureInstrumentsSeeded();
    const instruments = await db
      .select()
      .from(schema.instruments)
      .where(
        and(
          eq(schema.instruments.isActive, true),
          eq(schema.instruments.segment, "EQ"),
        ),
      )
      .limit(6);
    await syncLimited(instruments, 3);
    const portfolio = await freshPortfolio();
    const limits = riskLimitsFor(portfolio.cashBalanceInr, riskProfile ?? null);

    const analysed = await Promise.all(
      instruments.map(async (inst) => {
        const candles = await loadCandles(inst.id);
        const analysis = await buildAnalysis(inst, candles, limits);
        return analysis;
      }),
    );
    const valid = analysed.filter(
      (a): a is TraderAnalysisView => a !== null,
    );
    const buys = valid
      .filter((a) => a.decision === "BUY")
      .sort((a, b) => b.riskRewardRatio - a.riskRewardRatio);
    const others = valid.filter((a) => a.decision !== "BUY");

    if (buys.length === 0) {
      const closest = others
        .filter((a) => a.decision === "HOLD")
        .slice(0, 3)
        .map((a) => `${a.symbol} ${inr(a.currentPrice)} (${a.marketRegime})`);
      return {
        intent,
        reply: `I scanned ${valid.length} Nifty stocks right now. No stock has a confirmed BUY (two or more strategies agreeing). ${
          closest.length > 0
            ? `Neutral now: ${closest.join(", ")}.`
            : "Volatility or data filters blocked fresh entries."
        }`,
        analysis: valid[0],
        portfolio,
        suggestions: [
          valid[0] ? `Analyze ${valid[0].symbol}` : "Analyze RELIANCE",
          "Show my portfolio",
          "Teach me how to trade",
        ],
      };
    }

    const top = buys.slice(0, 3);
    const lines = top.map(
      (a, index) =>
        `${index + 1}. ${a.symbol} at ${inr(a.currentPrice)} — entry ${inr(a.entryMin)}–${inr(a.entryMax)}, stop-loss ${inr(a.stopLoss)}, target ${inr(a.target1)}. ${a.reasons[0] ?? ""}`,
    );
    return {
      intent,
      reply: [
        `I scanned ${valid.length} Nifty stocks with fresh Yahoo Finance data and found ${buys.length} BUY idea(s):`,
        ...lines,
        "Say \"analyze SYMBOL\" for details or \"buy SYMBOL\" to place a paper order.",
      ].join("\n"),
      analysis: top[0],
      portfolio,
      suggestions: [
        `Buy ${top[0]!.symbol}`,
        `Analyze ${top[0]!.symbol}`,
        "Show my portfolio",
      ],
    };
  }

  // BUY / SELL / ANALYZE need an instrument.
  const instrument = await resolveInstrument(message, intent);
  if (!instrument) {
    return {
      intent,
      reply:
        "Tell me the NSE stock symbol too. For example: \"analyze RELIANCE\", \"buy 5 TCS\" or \"sell all ITC\".",
      portfolio: await freshPortfolio(),
      suggestions: ["Analyze RELIANCE", "Buy 5 RELIANCE", "Show my portfolio"],
    };
  }

  const syncResult = await syncInstrumentCandles(instrument);
  const candles = await loadCandles(instrument.id);

  if (candles.length === 0) {
    const portfolio = await freshPortfolio();
    return {
      intent,
      symbol: instrument.symbol,
      reply: `I could not get price data for ${instrument.symbol} from Yahoo Finance right now${syncResult.error ? ` (${syncResult.error})` : ""}. Check that the NSE symbol is correct and try again.`,
      portfolio,
      suggestions: [`Analyze ${instrument.symbol}`, "Show my portfolio"],
    };
  }

  const { account: currentAccount } = await ensureAccount(ownerEmail, orgId);
  const limits = riskLimitsFor(currentAccount.cashBalanceInr, riskProfile ?? null);
  const analysis = await buildAnalysis(instrument, candles, limits);

  if (intent === "ANALYZE") {
    const portfolio = await freshPortfolio();
    return {
      intent,
      symbol: instrument.symbol,
      analysis: analysis ?? undefined,
      reply: analysis
        ? describeAnalysis(analysis)
        : `No candles found for ${instrument.symbol}.`,
      portfolio,
      suggestions: [
        `Buy ${instrument.symbol}`,
        `Sell ${instrument.symbol}`,
        "Show my portfolio",
      ],
    };
  }

  const parsedQty = parseQty(message);
  const latestPrice = candles[candles.length - 1]!.close;

  if (intent === "SELL") {
    const [pos] = await db
      .select()
      .from(schema.paperPositions)
      .where(
        and(
          eq(schema.paperPositions.ownerEmail, ownerEmail),
          eq(schema.paperPositions.instrumentId, instrument.id),
        ),
      )
      .limit(1);
    if (!pos || pos.qty <= 0) {
      return {
        intent,
        symbol: instrument.symbol,
        analysis: analysis ?? undefined,
        reply: `You do not hold ${instrument.symbol} in your paper account. Say "buy 5 ${instrument.symbol}" first.`,
        portfolio: await freshPortfolio(),
        suggestions: [
          `Buy 5 ${instrument.symbol}`,
          "Show my portfolio",
          "What should I buy today?",
        ],
      };
    }

    let qty = pos.qty;
    if (!parsedQty.all && parsedQty.qty !== undefined) {
      const looksLikeAmount = /(?:worth|for|of|₹|rs\.?|inr)/.test(
        message.toLowerCase(),
      );
      if (looksLikeAmount) {
        qty = Math.max(1, Math.floor(parsedQty.qty / latestPrice));
      } else {
        qty = parsedQty.qty;
      }
    }
    if (qty > pos.qty) {
      return {
        intent,
        symbol: instrument.symbol,
        reply: `You hold only ${pos.qty} share(s) of ${instrument.symbol}, so I cannot sell ${qty}.`,
        portfolio: await freshPortfolio(),
        suggestions: [
          `Sell all ${instrument.symbol}`,
          "Show my portfolio",
        ],
      };
    }

    const cashBefore = currentAccount.cashBalanceInr;
    try {
      const order = await executePaperOrder({
        ownerEmail,
        orgId,
        instrumentId: instrument.id,
        side: "SELL",
        qty,
        timeframe: TIMEFRAME,
      });
      const portfolio = await freshPortfolio();
      const orderValue = Number((order.fillPrice * order.qty).toFixed(2));
      const cashDelta = Number(
        (order.newCashBalanceInr - cashBefore).toFixed(2),
      );
      const trade: TraderTradeView = {
        symbol: order.symbol,
        side: "SELL",
        qty: order.qty,
        fillPrice: order.fillPrice,
        orderValueInr: orderValue,
        chargesInr: order.chargesInr,
        realizedPnlInr: order.realizedPnlInr,
        cashDeltaInr: cashDelta,
        cashBalanceInr: order.newCashBalanceInr,
      };
      const pnlSign = order.realizedPnlInr >= 0 ? "+" : "";
      return {
        intent,
        symbol: instrument.symbol,
        analysis: analysis ?? undefined,
        trade,
        reply: [
          `Sold ${order.qty} ${order.symbol} at ${inr(order.fillPrice)} (order value ${inr(orderValue)}).`,
          `${inr(Math.max(0, cashDelta + order.chargesInr))} sale value, minus ${inr(order.chargesInr)} charges, = ${inr(cashDelta)} credited to your paper cash balance.`,
          `Realized P&L: ${pnlSign}${inr(order.realizedPnlInr)}. New cash balance: ${inr(order.newCashBalanceInr)}.`,
        ].join("\n"),
        portfolio,
        suggestions: [
          "Show my portfolio",
          "What should I buy today?",
          `Analyze ${instrument.symbol}`,
        ],
      };
    } catch (err) {
      return {
        intent,
        symbol: instrument.symbol,
        analysis: analysis ?? undefined,
        reply: `Sell failed: ${err instanceof Error ? err.message : "order rejected"}.`,
        portfolio: await freshPortfolio(),
        suggestions: ["Show my portfolio", `Analyze ${instrument.symbol}`],
      };
    }
  }

  // BUY
  const [existingPos] = await db
    .select()
    .from(schema.paperPositions)
    .where(
      and(
        eq(schema.paperPositions.ownerEmail, ownerEmail),
        eq(schema.paperPositions.instrumentId, instrument.id),
      ),
    )
    .limit(1);
  const openPositions = await db
    .select({ qty: schema.paperPositions.qty })
    .from(schema.paperPositions)
    .where(eq(schema.paperPositions.ownerEmail, ownerEmail));
  const openCount = openPositions.filter((p) => p.qty > 0).length;
  const maxPositions = limits.maxSimultaneousPositions;
  if ((!existingPos || existingPos.qty <= 0) && openCount >= maxPositions) {
    return {
      intent,
      symbol: instrument.symbol,
      analysis: analysis ?? undefined,
      reply: `Risk limit reached: you already hold ${openCount} open position(s) (max ${maxPositions}). Sell something first before buying ${instrument.symbol}.`,
      portfolio: await freshPortfolio(),
      suggestions: ["Show my portfolio", "What should I sell?"],
    };
  }

  const stopFromAtr =
    analysis?.stopLoss && analysis.stopLoss > 0
      ? analysis.stopLoss
      : Number((latestPrice * 0.97).toFixed(2));
  const stopForSizing =
    stopFromAtr < latestPrice ? stopFromAtr : Number((latestPrice * 0.97).toFixed(2));

  const requestedQty = parsedQty.qty;
  let qty: number | undefined = requestedQty;
  if (requestedQty !== undefined) {
    const looksLikeAmount = /(?:worth|for|of|₹|rs\.?|inr)/.test(
      message.toLowerCase(),
    );
    if (looksLikeAmount) {
      const budget = Math.min(requestedQty, currentAccount.cashBalanceInr);
      qty = Math.floor(budget / latestPrice);
    }
  } else {
    const sizing = evaluatePreTradeRisk({
      entryPrice: latestPrice,
      stopLoss: stopForSizing,
      tickSize: instrument.tickSize,
      lotSize: instrument.lotSize,
      limits,
      openPositionsCount: openCount,
    });
    qty = sizing.suggestedQty;
  }

  if (!qty || qty < 1) {
    return {
      intent,
      symbol: instrument.symbol,
      analysis: analysis ?? undefined,
      reply: `I could not size a ${instrument.symbol} order at ${inr(latestPrice)} within your risk limits (cash ${inr(currentAccount.cashBalanceInr)}). Try a smaller amount or tell me an exact quantity like "buy 1 ${instrument.symbol}".`,
      portfolio: await freshPortfolio(),
      suggestions: [
        `Analyze ${instrument.symbol}`,
        "Show my portfolio",
      ],
    };
  }

  const cashBefore = currentAccount.cashBalanceInr;
  const stopLoss = stopForSizing;
  const target1 =
    analysis?.target1 && analysis.target1 > latestPrice
      ? analysis.target1
      : Number((latestPrice + (latestPrice - stopLoss) * 1.5).toFixed(2));

  try {
    const order = await executePaperOrder({
      ownerEmail,
      orgId,
      instrumentId: instrument.id,
      side: "BUY",
      qty,
      stopLoss,
      target1,
      timeframe: TIMEFRAME,
    });
    const portfolio = await freshPortfolio();
    const orderValue = Number((order.fillPrice * order.qty).toFixed(2));
    const cashDelta = Number(
      (order.newCashBalanceInr - cashBefore).toFixed(2),
    );
    const trade: TraderTradeView = {
      symbol: order.symbol,
      side: "BUY",
      qty: order.qty,
      fillPrice: order.fillPrice,
      orderValueInr: orderValue,
      chargesInr: order.chargesInr,
      realizedPnlInr: order.realizedPnlInr,
      cashDeltaInr: cashDelta,
      cashBalanceInr: order.newCashBalanceInr,
    };
    return {
      intent,
      symbol: instrument.symbol,
      analysis: analysis ?? undefined,
      trade,
      reply: [
        `Bought ${order.qty} ${order.symbol} at ${inr(order.fillPrice)}. Order value ${inr(orderValue)} + ${inr(order.chargesInr)} charges.`,
        `Cash debited: ${inr(Math.abs(cashDelta))}. Cash balance: ${inr(order.newCashBalanceInr)}.`,
        `Stop-loss set at ${inr(stopLoss)}, target at ${inr(target1)}.`,
      ].join("\n"),
      portfolio,
      suggestions: [
        `Sell all ${instrument.symbol}`,
        `Analyze ${instrument.symbol}`,
        "Show my portfolio",
      ],
    };
  } catch (err) {
    return {
      intent,
      symbol: instrument.symbol,
      analysis: analysis ?? undefined,
      reply: `Buy failed: ${err instanceof Error ? err.message : "order rejected"}.`,
      portfolio: await freshPortfolio(),
      suggestions: [
        `Analyze ${instrument.symbol}`,
        "Show my portfolio",
      ],
    };
  }
}
