import type { IndicatorSnapshot, MarketRegime } from "./types.js";

export function detectMarketRegime(ind: IndicatorSnapshot): MarketRegime {
  const atrPct = ind.close > 0 ? (ind.atr14 / ind.close) * 100 : 0;
  if (atrPct >= 3.5) return "HIGH_VOLATILITY";
  if (ind.ema20 > ind.ema50 && ind.close > ind.ema20 && ind.adx14 >= 20) {
    return "BULLISH";
  }
  if (ind.ema20 < ind.ema50 && ind.close < ind.ema20 && ind.adx14 >= 20) {
    return "BEARISH";
  }
  if (atrPct <= 1.0 && ind.adx14 < 18) return "LOW_VOLATILITY";
  return "SIDEWAYS";
}
