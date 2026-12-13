import { describe, expect, it } from "vitest";
import { analyzePortfolioIntelligence } from "./portfolio-intelligence";

describe("Phase 6 Portfolio Intelligence", () => {
  it("flags single-stock and sector over-concentration accurately", () => {
    const summary = analyzePortfolioIntelligence([
      {
        symbol: "HDFCBANK",
        exchange: "NSE",
        sector: "Financial Services",
        qty: 20,
        avgPrice: 1500,
        lastPrice: 1600,
        investedInr: 30000,
        currentValueInr: 32000,
        unrealizedPnlInr: 2000,
      },
      {
        symbol: "ICICIBANK",
        exchange: "NSE",
        sector: "Financial Services",
        qty: 10,
        avgPrice: 1000,
        lastPrice: 1100,
        investedInr: 10000,
        currentValueInr: 11000,
        unrealizedPnlInr: 1000,
      },
      {
        symbol: "TCS",
        exchange: "NSE",
        sector: "IT",
        qty: 5,
        avgPrice: 3500,
        lastPrice: 3600,
        investedInr: 17500,
        currentValueInr: 18000,
        unrealizedPnlInr: 500,
      },
    ]);
    expect(summary.totalUnrealizedPnlInr).toBe(3500);
    expect(summary.insights.some((i) => i.code === "OVER_CONCENTRATED_STOCK")).toBe(true);
    expect(summary.insights.some((i) => i.code === "EXCESSIVE_SECTOR_EXPOSURE")).toBe(true);
  });
});
