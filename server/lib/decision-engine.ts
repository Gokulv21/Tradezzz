import { computeIndicatorSnapshot } from "./quant/indicators.js";
import { detectMarketRegime } from "./quant/regime.js";
import {
  evaluateBreakout,
  evaluateMeanReversion,
  evaluateMomentum,
  evaluateTrendFollowing,
} from "./quant/strategies.js";
import type {
  CandleDataStatus,
  IndicatorSnapshot,
  MarketRegime,
  OhlcvCandle,
  StrategyEvaluation,
} from "./quant/types.js";
import {
  evaluatePreTradeRisk,
  roundToTick,
  type RiskProfileLimits,
} from "./risk-engine.js";

export type TradeDecisionType = "BUY" | "SELL" | "HOLD" | "NO_TRADE";

export interface TradeDecisionOutput {
  symbol: string;
  exchange: string;
  decision: TradeDecisionType;
  sellActionType: "NONE" | "EXIT_OR_REDUCE" | "NO_HOLDING_NO_ACTION";
  strategyName: string;
  strategyVersion: string;
  marketRegime: MarketRegime;
  currentPrice: number;
  entryMin: number;
  entryMax: number;
  stopLoss: number;
  target1: number;
  target2: number;
  suggestedQty: number;
  riskRewardRatio: number;
  estimatedChargesInr: number;
  indicators: IndicatorSnapshot | null;
  strategyVotes: StrategyEvaluation[];
  reasons: string[];
  riskWarnings: string[];
  dataStatus: CandleDataStatus;
  dataTimestamp: string;
  expiresAt: string;
}

/**
 * Evaluates normalized historical candles through multiple deterministic
 * strategy modules and the independent Risk Engine.
 * Always returns NO_TRADE if data is insufficient or risk checks fail.
 */
export function generateTradeDecision(params: {
  symbol: string;
  exchange: string;
  tickSize: number;
  lotSize: number;
  candles: OhlcvCandle[];
  dataStatus: CandleDataStatus;
  riskLimits: RiskProfileLimits;
  userHoldsInstrument?: boolean;
}): TradeDecisionOutput {
  const {
    symbol,
    exchange,
    tickSize,
    lotSize,
    candles,
    dataStatus,
    riskLimits,
    userHoldsInstrument = false,
  } = params;

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString();
  const latestCandle = candles[candles.length - 1];
  const dataTimestamp = latestCandle?.timestampUtc ?? now.toISOString();
  const currentPrice = latestCandle?.close ?? 0;

  const indicators = computeIndicatorSnapshot(candles);
  if (!indicators || candles.length < 50 || currentPrice <= 0) {
    return {
      symbol,
      exchange,
      decision: "NO_TRADE",
      sellActionType: "NONE",
      strategyName: "MULTI_STRATEGY_CONSENSUS",
      strategyVersion: "1.0.0",
      marketRegime: "SIDEWAYS",
      currentPrice,
      entryMin: 0,
      entryMax: 0,
      stopLoss: 0,
      target1: 0,
      target2: 0,
      suggestedQty: 0,
      riskRewardRatio: 0,
      estimatedChargesInr: 0,
      indicators: null,
      strategyVotes: [],
      reasons: [
        `Insufficient historical candles (${candles.length}/50 minimum required for EMA50, ADX14, and Donchian20).`,
      ],
      riskWarnings: ["NO TRADE: Reliable decision requires >= 50 valid candles."],
      dataStatus,
      dataTimestamp,
      expiresAt,
    };
  }

  const regime = detectMarketRegime(indicators);
  const votes: StrategyEvaluation[] = [
    evaluateTrendFollowing(indicators),
    evaluateMomentum(indicators),
    evaluateBreakout(indicators),
    evaluateMeanReversion(indicators),
  ];

  const buyVotes = votes.filter((v) => v.direction === "BUY");
  const sellVotes = votes.filter((v) => v.direction === "SELL");

  // Require >= 2 independent modules agreeing (never rely on a single indicator).
  let rawDecision: TradeDecisionType = "HOLD";
  let leadStrategy = votes[0]!;
  if (buyVotes.length >= 2 && buyVotes.length > sellVotes.length) {
    rawDecision = "BUY";
    leadStrategy = buyVotes.sort((a, b) => b.confidence - a.confidence)[0]!;
  } else if (sellVotes.length >= 2 && sellVotes.length > buyVotes.length) {
    rawDecision = "SELL";
    leadStrategy = sellVotes.sort((a, b) => b.confidence - a.confidence)[0]!;
  }

  if (regime === "HIGH_VOLATILITY" && rawDecision === "BUY") {
    return {
      symbol,
      exchange,
      decision: "NO_TRADE",
      sellActionType: "NONE",
      strategyName: leadStrategy.strategyName,
      strategyVersion: leadStrategy.strategyVersion,
      marketRegime: regime,
      currentPrice,
      entryMin: 0,
      entryMax: 0,
      stopLoss: 0,
      target1: 0,
      target2: 0,
      suggestedQty: 0,
      riskRewardRatio: 0,
      estimatedChargesInr: 0,
      indicators,
      strategyVotes: votes,
      reasons: [
        "Market regime detected as HIGH_VOLATILITY (ATR > 3.5% of price).",
      ],
      riskWarnings: ["NO TRADE: Volatility exceeds safe cash-equity threshold."],
      dataStatus,
      dataTimestamp,
      expiresAt,
    };
  }

  if (rawDecision === "HOLD") {
    return {
      symbol,
      exchange,
      decision: "HOLD",
      sellActionType: "NONE",
      strategyName: "MULTI_STRATEGY_CONSENSUS",
      strategyVersion: "1.0.0",
      marketRegime: regime,
      currentPrice,
      entryMin: currentPrice,
      entryMax: currentPrice,
      stopLoss: 0,
      target1: 0,
      target2: 0,
      suggestedQty: 0,
      riskRewardRatio: 0,
      estimatedChargesInr: 0,
      indicators,
      strategyVotes: votes,
      reasons: [
        `No multi-strategy consensus (${buyVotes.length} BUY, ${sellVotes.length} SELL; >= 2 required).`,
      ],
      riskWarnings: [],
      dataStatus,
      dataTimestamp,
      expiresAt,
    };
  }

  const atrStopDist = Math.max(indicators.atr14 * 1.5, currentPrice * 0.01);
  const entryMin = roundToTick(currentPrice - indicators.atr14 * 0.2, tickSize);
  const entryMax = roundToTick(currentPrice + indicators.atr14 * 0.2, tickSize);

  const stopLoss =
    rawDecision === "BUY"
      ? roundToTick(currentPrice - atrStopDist, tickSize)
      : roundToTick(currentPrice + atrStopDist, tickSize);
  const target1 =
    rawDecision === "BUY"
      ? roundToTick(currentPrice + atrStopDist * 1.5, tickSize)
      : roundToTick(currentPrice - atrStopDist * 1.5, tickSize);
  const target2 =
    rawDecision === "BUY"
      ? roundToTick(currentPrice + atrStopDist * 3.0, tickSize)
      : roundToTick(currentPrice - atrStopDist * 3.0, tickSize);

  const riskCheck = evaluatePreTradeRisk({
    entryPrice: currentPrice,
    stopLoss,
    tickSize,
    lotSize,
    limits: riskLimits,
  });

  if (rawDecision === "BUY" && !riskCheck.approved) {
    return {
      symbol,
      exchange,
      decision: "NO_TRADE",
      sellActionType: "NONE",
      strategyName: leadStrategy.strategyName,
      strategyVersion: leadStrategy.strategyVersion,
      marketRegime: regime,
      currentPrice,
      entryMin,
      entryMax,
      stopLoss,
      target1,
      target2,
      suggestedQty: 0,
      riskRewardRatio: 1.5,
      estimatedChargesInr: 0,
      indicators,
      strategyVotes: votes,
      reasons: leadStrategy.reasons,
      riskWarnings: [
        `Rejected by independent Risk Engine (${riskCheck.rejectionReason})`,
        ...riskCheck.warnings,
      ],
      dataStatus,
      dataTimestamp,
      expiresAt,
    };
  }

  const sellActionType =
    rawDecision === "SELL"
      ? userHoldsInstrument
        ? "EXIT_OR_REDUCE"
        : "NO_HOLDING_NO_ACTION"
      : "NONE";

  const warnings = [...riskCheck.warnings];
  if (dataStatus === "SIMULATED") {
    warnings.push("Generated on SIMULATED sample candles — not live market data.");
  }
  if (rawDecision === "SELL" && !userHoldsInstrument) {
    warnings.push(
      "SELL signal indicates bearish conditions; cash-equity shorting is not enabled.",
    );
  }

  return {
    symbol,
    exchange,
    decision: rawDecision,
    sellActionType,
    strategyName: leadStrategy.strategyName,
    strategyVersion: leadStrategy.strategyVersion,
    marketRegime: regime,
    currentPrice,
    entryMin,
    entryMax,
    stopLoss,
    target1,
    target2,
    suggestedQty: rawDecision === "BUY" ? riskCheck.suggestedQty : 0,
    riskRewardRatio: 1.5,
    estimatedChargesInr: riskCheck.estimatedChargesInr,
    indicators,
    strategyVotes: votes,
    reasons: (rawDecision === "BUY" ? buyVotes : sellVotes).flatMap(
      (v) => v.reasons,
    ),
    riskWarnings: warnings,
    dataStatus,
    dataTimestamp,
    expiresAt,
  };
}
