export type CandleDataStatus = "LIVE" | "DELAYED" | "HISTORICAL" | "SIMULATED";

export interface OhlcvCandle {
  timestampUtc: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type MarketRegime =
  | "BULLISH"
  | "BEARISH"
  | "SIDEWAYS"
  | "HIGH_VOLATILITY"
  | "LOW_VOLATILITY";

export interface IndicatorSnapshot {
  close: number;
  ema20: number;
  ema50: number;
  sma20: number;
  rsi14: number;
  roc10: number;
  atr14: number;
  adx14: number;
  bollingerUpper: number;
  bollingerLower: number;
  donchianHigh20: number;
  donchianLow20: number;
  relativeVolume: number;
}

export type StrategySignalDirection = "BUY" | "SELL" | "HOLD" | "NO_TRADE";

export interface StrategyEvaluation {
  strategyName: string;
  strategyVersion: string;
  hypothesis: string;
  direction: StrategySignalDirection;
  confidence: number; // 0..1
  reasons: string[];
}
