import { describe, expect, it } from "vitest";
import { runZeroLookaheadBacktest } from "./backtest-engine";
import type { OhlcvCandle } from "./quant/types";

function buildBacktestSeries(count: number): OhlcvCandle[] {
  const candles: OhlcvCandle[] = [];
  let price = 1000;
  for (let i = 0; i < count; i++) {
    const wave = i < 70 ? 5 : i < 85 ? -8 : 10;
    const open = price;
    const close = Math.max(100, price + wave);
    const high = Math.max(open, close) + 4;
    const low = Math.min(open, close) - 4;
    const volume = i % 7 === 0 ? 220000 : 120000;
    candles.push({
      timestampUtc: new Date(Date.UTC(2025, 0, 1 + i)).toISOString(),
      open,
      high,
      low,
      close,
      volume,
    });
    price = close;
  }
  return candles;
}

describe("Phase 3 Zero-Lookahead Backtest Engine", () => {
  it("returns 0 trades when candles < 60", () => {
    const report = runZeroLookaheadBacktest({
      symbol: "RELIANCE",
      exchange: "NSE",
      strategyName: "MULTI_STRATEGY_CONSENSUS",
      candles: buildBacktestSeries(40),
      dataStatus: "HISTORICAL",
      initialCapitalInr: 100000,
    });
    expect(report.totalTrades).toBe(0);
    expect(report.finalCapitalInr).toBe(100000);
  });

  it("executes realistic trades with charges and computes metrics", () => {
    const report = runZeroLookaheadBacktest({
      symbol: "RELIANCE",
      exchange: "NSE",
      strategyName: "TREND_EMA_ADX",
      candles: buildBacktestSeries(110),
      dataStatus: "SIMULATED",
      initialCapitalInr: 100000,
    });
    expect(report.totalTrades).toBeGreaterThan(0);
    expect(report.totalChargesInr).toBeGreaterThan(0);
    expect(report.equityCurve.length).toBeGreaterThan(0);
    expect(report.disclaimer).toContain("never guarantees future returns");
  });
});
