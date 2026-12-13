import { describe, expect, it } from "vitest";
import { simulatePaperFill } from "./paper-engine";

describe("Phase 5 Paper Trading Fill Simulator", () => {
  it("applies adverse slippage and NSE charges on BUY", () => {
    const fill = simulatePaperFill({
      side: "BUY",
      referencePrice: 1000,
      qty: 10,
      tickSize: 0.05,
      slippageBps: 10,
    });
    expect(fill.fillPrice).toBeGreaterThan(1000);
    expect(fill.chargesInr).toBeGreaterThan(0);
    expect(fill.totalCashImpactInr).toBeLessThan(-10000);
  });

  it("applies adverse slippage and NSE charges on SELL", () => {
    const fill = simulatePaperFill({
      side: "SELL",
      referencePrice: 1100,
      qty: 10,
      tickSize: 0.05,
      slippageBps: 10,
    });
    expect(fill.fillPrice).toBeLessThan(1100);
    expect(fill.chargesInr).toBeGreaterThan(0);
    expect(fill.totalCashImpactInr).toBeGreaterThan(10000);
  });
});
