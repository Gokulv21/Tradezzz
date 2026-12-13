import type { IndicatorSnapshot, StrategyEvaluation } from "./types.js";

/**
 * A. Trend Following: EMA20/EMA50 alignment + Price confirmation + ADX strength.
 */
export function evaluateTrendFollowing(
  ind: IndicatorSnapshot,
): StrategyEvaluation {
  const reasons: string[] = [];
  let direction: StrategyEvaluation["direction"] = "HOLD";
  let confidence = 0.4;

  if (ind.ema20 > ind.ema50 && ind.close > ind.ema20 && ind.adx14 >= 20) {
    direction = "BUY";
    confidence = Math.min(0.9, 0.55 + (ind.adx14 - 20) * 0.01);
    reasons.push(
      `EMA20 (${ind.ema20.toFixed(2)}) above EMA50 (${ind.ema50.toFixed(2)})`,
      `Price (${ind.close.toFixed(2)}) trading above EMA20`,
      `ADX (${ind.adx14.toFixed(1)}) confirms trend strength (>= 20)`,
    );
  } else if (
    ind.ema20 < ind.ema50 &&
    ind.close < ind.ema20 &&
    ind.adx14 >= 20
  ) {
    direction = "SELL";
    confidence = Math.min(0.9, 0.55 + (ind.adx14 - 20) * 0.01);
    reasons.push(
      `EMA20 (${ind.ema20.toFixed(2)}) below EMA50 (${ind.ema50.toFixed(2)})`,
      `Price (${ind.close.toFixed(2)}) trading below EMA20`,
      `ADX (${ind.adx14.toFixed(1)}) confirms downtrend strength`,
    );
  } else {
    reasons.push("No confirmed EMA + ADX trend alignment");
  }

  return {
    strategyName: "TREND_EMA_ADX",
    strategyVersion: "1.0.0",
    hypothesis:
      "Trend persistence when EMA20 aligns with EMA50 and ADX >= 20.",
    direction,
    confidence,
    reasons,
  };
}

/**
 * B. Momentum: RSI momentum band + Rate of Change + Relative Volume.
 */
export function evaluateMomentum(ind: IndicatorSnapshot): StrategyEvaluation {
  const reasons: string[] = [];
  let direction: StrategyEvaluation["direction"] = "HOLD";
  let confidence = 0.4;

  if (
    ind.rsi14 >= 55 &&
    ind.rsi14 <= 72 &&
    ind.roc10 > 1.5 &&
    ind.relativeVolume >= 1.1
  ) {
    direction = "BUY";
    confidence = 0.7;
    reasons.push(
      `RSI (${ind.rsi14.toFixed(1)}) in bullish momentum zone (55–72)`,
      `10-bar ROC (+${ind.roc10.toFixed(2)}%) positive`,
      `Relative volume (${ind.relativeVolume.toFixed(2)}x) confirms participation`,
    );
  } else if (ind.rsi14 <= 42 && ind.roc10 < -1.5) {
    direction = "SELL";
    confidence = 0.65;
    reasons.push(
      `RSI (${ind.rsi14.toFixed(1)}) weakening below 42`,
      `10-bar ROC (${ind.roc10.toFixed(2)}%) negative`,
    );
  } else {
    reasons.push("Momentum indicators neutral");
  }

  return {
    strategyName: "MOMENTUM_RSI_ROC",
    strategyVersion: "1.0.0",
    hypothesis:
      "Positive momentum persists when RSI, ROC, and volume expand together.",
    direction,
    confidence,
    reasons,
  };
}

/**
 * C. Breakout: 20-bar Donchian Channel breakout + Volume expansion.
 */
export function evaluateBreakout(ind: IndicatorSnapshot): StrategyEvaluation {
  const reasons: string[] = [];
  let direction: StrategyEvaluation["direction"] = "HOLD";
  let confidence = 0.4;

  if (ind.close > ind.donchianHigh20 && ind.relativeVolume >= 1.3) {
    direction = "BUY";
    confidence = 0.78;
    reasons.push(
      `Close (${ind.close.toFixed(2)}) broke above 20-bar Donchian High (${ind.donchianHigh20.toFixed(2)})`,
      `Volume surge (${ind.relativeVolume.toFixed(2)}x avg) confirms breakout`,
    );
  } else if (ind.close < ind.donchianLow20 && ind.relativeVolume >= 1.2) {
    direction = "SELL";
    confidence = 0.75;
    reasons.push(
      `Close (${ind.close.toFixed(2)}) broke below 20-bar Donchian Low (${ind.donchianLow20.toFixed(2)})`,
      `Volume expansion (${ind.relativeVolume.toFixed(2)}x avg) on breakdown`,
    );
  } else {
    reasons.push("Price inside 20-bar Donchian range");
  }

  return {
    strategyName: "BREAKOUT_DONCHIAN_VOL",
    strategyVersion: "1.0.0",
    hypothesis:
      "Range expansion above 20-bar highs with >=1.3x volume signals directional continuation.",
    direction,
    confidence,
    reasons,
  };
}

/**
 * D. Mean Reversion: Bollinger Band deviation + RSI extreme.
 */
export function evaluateMeanReversion(
  ind: IndicatorSnapshot,
): StrategyEvaluation {
  const reasons: string[] = [];
  let direction: StrategyEvaluation["direction"] = "HOLD";
  let confidence = 0.4;

  if (ind.close <= ind.bollingerLower && ind.rsi14 <= 32) {
    direction = "BUY";
    confidence = 0.65;
    reasons.push(
      `Price (${ind.close.toFixed(2)}) at/below Lower Bollinger Band (${ind.bollingerLower.toFixed(2)})`,
      `RSI (${ind.rsi14.toFixed(1)}) oversold (<= 32)`,
    );
  } else if (ind.close >= ind.bollingerUpper && ind.rsi14 >= 74) {
    direction = "SELL";
    confidence = 0.65;
    reasons.push(
      `Price (${ind.close.toFixed(2)}) at/above Upper Bollinger Band (${ind.bollingerUpper.toFixed(2)})`,
      `RSI (${ind.rsi14.toFixed(1)}) overbought (>= 74)`,
    );
  } else {
    reasons.push("No statistical Bollinger + RSI extreme");
  }

  return {
    strategyName: "MEAN_REV_BB_RSI",
    strategyVersion: "1.0.0",
    hypothesis:
      "Extreme 2-sigma Bollinger deviations paired with RSI extremes revert toward SMA20.",
    direction,
    confidence,
    reasons,
  };
}
