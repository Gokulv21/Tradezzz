import { describe, expect, it } from "vitest";
import { generateTradeDecision } from "../decision-engine";
import { evaluatePreTradeRisk } from "../risk-engine";
import type { OhlcvCandle } from "./types";

function buildTrendingCandles(count: number, startPrice = 1000): OhlcvCandle[] {
  const candles: OhlcvCandle[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    const step = i < count - 5 ? 4 : 14;
    const open = price;
    const close = price + step;
    const high = close + 3;
    const low = open - 2;
    const volume = i < count - 1 ? 100000 : 250000;
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString();
    candles.push({ timestampUtc: date, open, high, low, close, volume });
    price = close;
  }
  return candles;
}

const defaultLimits = {
  capitalAllocatedInr: 100000,
  maxRiskPerTradePct: 1.5,
  maxDailyLossInr: 3000,
  maxPositionSizePct: 20,
  maxOrderValueInr: 25000,
  maxSimultaneousPositions: 5,
  killSwitchActive: false,
  dailyLockActive: false,
};

describe("Phase 2 Quant, Risk & Decision Engine", () => {
  it("returns NO_TRADE when historical candles are insufficient (<50)", () => {
    const decision = generateTradeDecision({
      symbol: "RELIANCE",
      exchange: "NSE",
      tickSize: 0.05,
      lotSize: 1,
      candles: buildTrendingCandles(20),
      dataStatus: "HISTORICAL",
      riskLimits: defaultLimits,
    });
    expect(decision.decision).toBe("NO_TRADE");
    expect(decision.suggestedQty).toBe(0);
  });

  it("generates a multi-strategy BUY decision with position size and charges on bullish breakout", () => {
    const decision = generateTradeDecision({
      symbol: "RELIANCE",
      exchange: "NSE",
      tickSize: 0.05,
      lotSize: 1,
      candles: buildTrendingCandles(65, 1000),
      dataStatus: "HISTORICAL",
      riskLimits: defaultLimits,
    });
    expect(decision.decision).toBe("BUY");
    expect(decision.suggestedQty).toBeGreaterThan(0);
    expect(decision.stopLoss).toBeLessThan(decision.currentPrice);
    expect(decision.target1).toBeGreaterThan(decision.currentPrice);
    expect(decision.estimatedChargesInr).toBeGreaterThan(0);
  });

  it("blocks BUY via independent Risk Engine when kill switch is active", () => {
    const risk = evaluatePreTradeRisk({
      entryPrice: 1200,
      stopLoss: 1170,
      tickSize: 0.05,
      lotSize: 1,
      limits: { ...defaultLimits, killSwitchActive: true },
    });
    expect(risk.approved).toBe(false);
    expect(risk.rejectionReason).toBe("RISK_KILL_SWITCH_ACTIVE");
    expect(risk.suggestedQty).toBe(0);
  });
});
