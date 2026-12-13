import { getIndianMarketStatus } from "./market-session.js";

export interface MentorContextData {
  question: string;
  profile: {
    fullName: string;
    tradingStyle: string;
    riskTolerance: string;
    capitalAllocatedInr: number;
    maxDailyLossInr: number;
    executionMode: string;
  } | null;
  riskProfile: {
    maxRiskPerTradePct: number;
    maxDailyLossInr: number;
    maxSimultaneousPositions: number;
    killSwitchActive: boolean;
    dailyLockActive: boolean;
  } | null;
  latestSignals: Array<{
    symbol: string;
    exchange: string;
    decision: string;
    strategyName: string;
    marketRegime: string;
    currentPrice: number;
    entryMin: number;
    entryMax: number;
    stopLoss: number;
    target1: number;
    target2: number;
    suggestedQty: number;
    riskRewardRatio: number;
    estimatedChargesInr: number;
    reasonsJson: string;
    riskWarningsJson: string;
    dataStatus: string;
    dataTimestamp: string;
  }>;
  latestBacktests: Array<{
    symbol: string;
    strategyName: string;
    totalReturnPct: number;
    winRatePct: number;
    profitFactor: number;
    maxDrawdownPct: number;
    sharpeRatio: number;
    oosReturnPct: number;
    totalTrades: number;
    dataStatus: string;
  }>;
}

export interface MentorResponse {
  headline: string;
  answer: string;
  keyFacts: string[];
  riskReminder: string;
}

/**
 * Deterministic, strictly grounded Personal Trading Mentor.
 * Never fabricates stock prices, indicators, or signals; never promises guaranteed returns.
 */
export function buildGroundedMentorReply(ctx: MentorContextData): MentorResponse {
  const q = ctx.question.toLowerCase();
  const market = getIndianMarketStatus(new Date(), "UNAVAILABLE");
  const riskReminder =
    "Reminder: Tradezzz is an educational & analytical workspace. Signals never guarantee profits, Mode B requires your explicit confirmation, and Risk Engine limits cannot be bypassed.";

  const sig = ctx.latestSignals[0];
  const bt = ctx.latestBacktests[0];

  if (q.includes("backtest") || q.includes("performance") || q.includes("history")) {
    if (!bt) {
      return {
        headline: "No backtest results found yet",
        answer:
          "You have not run a backtest yet. Go to Backtesting (/backtesting), select an instrument with at least 60 stored OHLCV candles, and run a validation test.",
        keyFacts: [
          `Market session: ${market.sessionLabel} (${market.istTime} IST)`,
        ],
        riskReminder,
      };
    }
    return {
      headline: `Backtest review: ${bt.symbol} (${bt.strategyName})`,
      answer: `Your latest backtest on ${bt.symbol} (${bt.dataStatus} data) executed ${bt.totalTrades} trades with a ${bt.totalReturnPct}% total return, ${bt.winRatePct}% win rate, and a ${bt.maxDrawdownPct}% maximum drawdown. Out-of-sample (30% unseen) return was ${bt.oosReturnPct}%.`,
      keyFacts: [
        `Profit Factor: ${bt.profitFactor} | Sharpe: ${bt.sharpeRatio}`,
        `Max Drawdown: -${bt.maxDrawdownPct}%`,
        `Data Provenance: ${bt.dataStatus}`,
      ],
      riskReminder,
    };
  }

  if (q.includes("risk") || q.includes("position") || q.includes("loss") || q.includes("capital")) {
    if (!ctx.profile || !ctx.riskProfile) {
      return {
        headline: "Onboarding & Risk Profile not configured",
        answer:
          "Please complete Onboarding & Risk (/account-settings) first so the Risk Engine knows your allocated capital, max risk per trade, and daily loss limit.",
        keyFacts: ["Default execution mode: Mode B (User-Confirmed)"],
        riskReminder,
      };
    }
    return {
      headline: `Risk posture for ${ctx.profile.fullName}`,
      answer: `You have ₹${ctx.profile.capitalAllocatedInr.toLocaleString("en-IN")} allocated for ${ctx.profile.tradingStyle} trading (${ctx.profile.riskTolerance} tolerance). Your Risk Engine caps each trade at ${ctx.riskProfile.maxRiskPerTradePct}% risk, daily loss at ₹${ctx.riskProfile.maxDailyLossInr.toLocaleString("en-IN")}, and simultaneous positions at ${ctx.riskProfile.maxSimultaneousPositions}.`,
      keyFacts: [
        `Execution Mode: ${ctx.profile.executionMode}`,
        `Kill Switch: ${ctx.riskProfile.killSwitchActive ? "ACTIVE" : "OFF"}`,
        `Daily Loss Lock: ${ctx.riskProfile.dailyLockActive ? "LOCKED" : "OPEN"}`,
      ],
      riskReminder,
    };
  }

  if (q.includes("reject") || q.includes("no_trade") || q.includes("no trade")) {
    const rejected = ctx.latestSignals.find((s) => s.decision === "NO_TRADE");
    if (!rejected) {
      return {
        headline: "No rejected (NO_TRADE) signals in recent history",
        answer:
          "None of your recent signals were rejected as NO_TRADE. Whenever data has <50 candles, volatility exceeds 3.5% ATR, or a trade violates your risk budget, the engine automatically returns NO_TRADE.",
        keyFacts: [
          `Recent signals checked: ${ctx.latestSignals.length}`,
        ],
        riskReminder,
      };
    }
    let warnings: string[] = [];
    try {
      warnings = JSON.parse(rejected.riskWarningsJson || "[]");
    } catch {
      // ignore
    }
    return {
      headline: `Why ${rejected.symbol} returned NO_TRADE`,
      answer: `${rejected.symbol} (${rejected.exchange}) was blocked with NO_TRADE to protect your capital. ${warnings.join(" ")}`,
      keyFacts: [
        `Market Regime: ${rejected.marketRegime}`,
        `Data Status: ${rejected.dataStatus}`,
      ],
      riskReminder,
    };
  }

  // Default: explain latest signal & market session
  if (!sig) {
    return {
      headline: `Market is ${market.sessionLabel}`,
      answer:
        "You don't have any evaluated trading signals yet. Sync instruments in Market Scanner (/market-scanner), load verified or SIMULATED candles, and run Quant Analysis in Trading Signals (/trading-signals).",
      keyFacts: [
        `IST Time: ${market.istTime} (${market.timezone})`,
        `Next event: ${market.nextEvent}`,
      ],
      riskReminder,
    };
  }

  let reasons: string[] = [];
  try {
    reasons = JSON.parse(sig.reasonsJson || "[]");
  } catch {
    // ignore
  }

  return {
    headline: `Latest Signal: ${sig.symbol} — ${sig.decision}`,
    answer:
      sig.decision === "BUY" || sig.decision === "SELL"
        ? `${sig.symbol} (${sig.exchange}) received a ${sig.decision} decision from ${sig.strategyName} in a ${sig.marketRegime} regime (Data: ${sig.dataStatus}). Suggested entry is ₹${sig.entryMin}–₹${sig.entryMax}, stop-loss at ₹${sig.stopLoss}, Target 1 at ₹${sig.target1}, Target 2 at ₹${sig.target2}, for ${sig.suggestedQty} shares (est. charges ₹${sig.estimatedChargesInr}).`
        : `${sig.symbol} (${sig.exchange}) currently shows ${sig.decision} in a ${sig.marketRegime} regime (${sig.dataStatus} data). No trade entry is recommended right now.`,
    keyFacts: [
      ...reasons.slice(0, 3),
      `Market Session: ${market.sessionLabel} (${market.istTime} IST)`,
    ],
    riskReminder,
  };
}
