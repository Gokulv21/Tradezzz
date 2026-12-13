export interface RiskProfileLimits {
  capitalAllocatedInr: number;
  maxRiskPerTradePct: number;
  maxDailyLossInr: number;
  maxPositionSizePct: number;
  maxOrderValueInr: number;
  maxSimultaneousPositions: number;
  killSwitchActive: boolean;
  dailyLockActive: boolean;
}

export interface PositionSizingInput {
  entryPrice: number;
  stopLoss: number;
  tickSize: number;
  lotSize: number;
  limits: RiskProfileLimits;
  openPositionsCount?: number;
}

export interface RiskEvaluationResult {
  approved: boolean;
  suggestedQty: number;
  estimatedOrderValueInr: number;
  estimatedChargesInr: number;
  maxLossAtStopInr: number;
  warnings: string[];
  rejectionReason: string | null;
}

export function roundToTick(price: number, tickSize = 0.05): number {
  if (tickSize <= 0) return Number(price.toFixed(2));
  const rounded = Math.round(price / tickSize) * tickSize;
  return Number(rounded.toFixed(2));
}

/**
 * Estimates Indian NSE cash-equity delivery statutory + brokerage charges (INR).
 * (Brokerage 0 or max ₹20, STT 0.1% on buy+sell, Exchange Txn 0.00297%, SEBI 0.0001%, Stamp 0.015%, GST 18%).
 */
export function estimateNseEquityCharges(orderValueInr: number): number {
  if (orderValueInr <= 0) return 0;
  const brokerage = Math.min(20, orderValueInr * 0.0003);
  const stt = orderValueInr * 0.001;
  const exchangeTxn = orderValueInr * 0.0000297;
  const sebi = orderValueInr * 0.000001;
  const stampDuty = orderValueInr * 0.00015;
  const gst = (brokerage + exchangeTxn + sebi) * 0.18;
  return Number(
    (brokerage + stt + exchangeTxn + sebi + stampDuty + gst).toFixed(2),
  );
}

/**
 * Independent Pre-Trade Risk Engine.
 * Impossible to bypass via AI or strategy signals.
 */
export function evaluatePreTradeRisk(
  input: PositionSizingInput,
): RiskEvaluationResult {
  const warnings: string[] = [];
  const { entryPrice, stopLoss, lotSize, limits } = input;
  const openCount = input.openPositionsCount ?? 0;

  if (limits.killSwitchActive) {
    return {
      approved: false,
      suggestedQty: 0,
      estimatedOrderValueInr: 0,
      estimatedChargesInr: 0,
      maxLossAtStopInr: 0,
      warnings: ["Emergency kill switch is active."],
      rejectionReason: "RISK_KILL_SWITCH_ACTIVE",
    };
  }

  if (limits.dailyLockActive) {
    return {
      approved: false,
      suggestedQty: 0,
      estimatedOrderValueInr: 0,
      estimatedChargesInr: 0,
      maxLossAtStopInr: 0,
      warnings: ["Daily loss lock is active for this account."],
      rejectionReason: "RISK_DAILY_LOCK_ACTIVE",
    };
  }

  if (openCount >= limits.maxSimultaneousPositions) {
    return {
      approved: false,
      suggestedQty: 0,
      estimatedOrderValueInr: 0,
      estimatedChargesInr: 0,
      maxLossAtStopInr: 0,
      warnings: [
        `Max simultaneous positions (${limits.maxSimultaneousPositions}) reached.`,
      ],
      rejectionReason: "RISK_MAX_POSITIONS_REACHED",
    };
  }

  const riskPerShare = Math.abs(entryPrice - stopLoss);
  if (entryPrice <= 0 || riskPerShare <= 0) {
    return {
      approved: false,
      suggestedQty: 0,
      estimatedOrderValueInr: 0,
      estimatedChargesInr: 0,
      maxLossAtStopInr: 0,
      warnings: ["Invalid entry/stop-loss distance."],
      rejectionReason: "RISK_INVALID_STOP_DISTANCE",
    };
  }

  const riskBudgetByTrade =
    (limits.capitalAllocatedInr * limits.maxRiskPerTradePct) / 100;
  const effectiveRiskBudget = Math.min(
    riskBudgetByTrade,
    limits.maxDailyLossInr,
  );

  const maxPositionValueByPct =
    (limits.capitalAllocatedInr * limits.maxPositionSizePct) / 100;
  const maxOrderBudget = Math.min(maxPositionValueByPct, limits.maxOrderValueInr);

  const qtyByRisk = Math.floor(effectiveRiskBudget / riskPerShare);
  const qtyByCapital = Math.floor(maxOrderBudget / entryPrice);
  const rawQty = Math.min(qtyByRisk, qtyByCapital);
  const effectiveLot = Math.max(1, lotSize);
  const suggestedQty = Math.floor(rawQty / effectiveLot) * effectiveLot;

  if (suggestedQty < effectiveLot) {
    return {
      approved: false,
      suggestedQty: 0,
      estimatedOrderValueInr: 0,
      estimatedChargesInr: 0,
      maxLossAtStopInr: 0,
      warnings: [
        `Share price (₹${entryPrice.toFixed(2)}) or stop distance (₹${riskPerShare.toFixed(2)}) exceeds risk/order budget.`,
      ],
      rejectionReason: "RISK_POSITION_SIZE_ZERO",
    };
  }

  const estimatedOrderValueInr = Number((suggestedQty * entryPrice).toFixed(2));
  const estimatedChargesInr = estimateNseEquityCharges(estimatedOrderValueInr);
  const maxLossAtStopInr = Number(
    (suggestedQty * riskPerShare + estimatedChargesInr).toFixed(2),
  );

  if (maxLossAtStopInr > limits.maxDailyLossInr) {
    warnings.push(
      `Estimated stop loss + charges (₹${maxLossAtStopInr}) is near daily loss limit.`,
    );
  }

  return {
    approved: true,
    suggestedQty,
    estimatedOrderValueInr,
    estimatedChargesInr,
    maxLossAtStopInr,
    warnings,
    rejectionReason: null,
  };
}
