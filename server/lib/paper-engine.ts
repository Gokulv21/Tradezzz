import { estimateNseEquityCharges, roundToTick } from "./risk-engine.js";

export interface SimulatedFillResult {
  fillPrice: number;
  grossValueInr: number;
  chargesInr: number;
  totalCashImpactInr: number;
}

/**
 * Simulates a realistic NSE/BSE cash-equity fill with slippage and statutory charges.
 */
export function simulatePaperFill(params: {
  side: "BUY" | "SELL";
  referencePrice: number;
  qty: number;
  tickSize?: number;
  slippageBps?: number;
}): SimulatedFillResult {
  const {
    side,
    referencePrice,
    qty,
    tickSize = 0.05,
    slippageBps = 5,
  } = params;
  const slipMult = slippageBps / 10000;
  const rawFill =
    side === "BUY"
      ? referencePrice * (1 + slipMult)
      : referencePrice * (1 - slipMult);
  const fillPrice = roundToTick(rawFill, tickSize);
  const grossValueInr = Number((fillPrice * qty).toFixed(2));
  const chargesInr = estimateNseEquityCharges(grossValueInr);
  const totalCashImpactInr =
    side === "BUY"
      ? Number(-(grossValueInr + chargesInr).toFixed(2))
      : Number((grossValueInr - chargesInr).toFixed(2));

  return {
    fillPrice,
    grossValueInr,
    chargesInr,
    totalCashImpactInr,
  };
}
