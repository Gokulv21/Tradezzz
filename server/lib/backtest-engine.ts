import { computeIndicatorSnapshot } from "./quant/indicators.js";
import {
  evaluateBreakout,
  evaluateMeanReversion,
  evaluateMomentum,
  evaluateTrendFollowing,
} from "./quant/strategies.js";
import type { CandleDataStatus, OhlcvCandle } from "./quant/types.js";
import { estimateNseEquityCharges, roundToTick } from "./risk-engine.js";

export type BacktestStrategyId =
  | "MULTI_STRATEGY_CONSENSUS"
  | "TREND_EMA_ADX"
  | "MOMENTUM_RSI_ROC"
  | "BREAKOUT_DONCHIAN_VOL"
  | "MEAN_REV_BB_RSI";

export interface BacktestTrade {
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  qty: number;
  grossPnlInr: number;
  chargesInr: number;
  netPnlInr: number;
  exitReason: "STOP_LOSS" | "TARGET_1" | "STRATEGY_EXIT" | "END_OF_DATA";
}

export interface BacktestReport {
  symbol: string;
  exchange: string;
  strategyName: BacktestStrategyId;
  dataStatus: CandleDataStatus;
  initialCapitalInr: number;
  finalCapitalInr: number;
  totalReturnPct: number;
  cagrPct: number;
  winRatePct: number;
  profitFactor: number;
  avgPnlInr: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  sortinoRatio: number;
  totalTrades: number;
  exposurePct: number;
  totalChargesInr: number;
  inSampleReturnPct: number;
  outOfSampleReturnPct: number;
  monteCarloP95DdPct: number;
  trades: BacktestTrade[];
  equityCurve: Array<{ date: string; equity: number }>;
  disclaimer: string;
}

function evaluateSignalAtBar(
  strategy: BacktestStrategyId,
  candlesUpToBar: OhlcvCandle[],
): "BUY" | "SELL" | "HOLD" {
  const ind = computeIndicatorSnapshot(candlesUpToBar);
  if (!ind) return "HOLD";

  if (strategy === "TREND_EMA_ADX") {
    const d = evaluateTrendFollowing(ind).direction;
    return d === "BUY" || d === "SELL" ? d : "HOLD";
  }
  if (strategy === "MOMENTUM_RSI_ROC") {
    const d = evaluateMomentum(ind).direction;
    return d === "BUY" || d === "SELL" ? d : "HOLD";
  }
  if (strategy === "BREAKOUT_DONCHIAN_VOL") {
    const d = evaluateBreakout(ind).direction;
    return d === "BUY" || d === "SELL" ? d : "HOLD";
  }
  if (strategy === "MEAN_REV_BB_RSI") {
    const d = evaluateMeanReversion(ind).direction;
    return d === "BUY" || d === "SELL" ? d : "HOLD";
  }

  const votes = [
    evaluateTrendFollowing(ind).direction,
    evaluateMomentum(ind).direction,
    evaluateBreakout(ind).direction,
    evaluateMeanReversion(ind).direction,
  ];
  const buys = votes.filter((v) => v === "BUY").length;
  const sells = votes.filter((v) => v === "SELL").length;
  if (buys >= 2 && buys > sells) return "BUY";
  if (sells >= 2 && sells > buys) return "SELL";
  return "HOLD";
}

function runDeterministicMonteCarloP95Drawdown(
  tradeReturnsPct: number[],
  iterations = 150,
): number {
  if (tradeReturnsPct.length === 0) return 0;
  const drawdowns: number[] = [];
  let seed = 42;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let it = 0; it < iterations; it++) {
    let eq = 100;
    let peak = 100;
    let maxDd = 0;
    for (let j = 0; j < tradeReturnsPct.length; j++) {
      const idx = Math.floor(nextRand() * tradeReturnsPct.length);
      const r = tradeReturnsPct[idx] ?? 0;
      eq = eq * (1 + r / 100);
      if (eq > peak) peak = eq;
      const dd = peak > 0 ? ((peak - eq) / peak) * 100 : 0;
      if (dd > maxDd) maxDd = dd;
    }
    drawdowns.push(maxDd);
  }
  drawdowns.sort((a, b) => a - b);
  const p95Idx = Math.min(
    drawdowns.length - 1,
    Math.floor(drawdowns.length * 0.95),
  );
  return Number((drawdowns[p95Idx] ?? 0).toFixed(2));
}

/**
 * Zero-lookahead bar-by-bar backtester:
 * - Signals are evaluated strictly on candles[0..i]
 * - Entries execute at candles[i+1].open + slippage
 * - Stop-loss / Target-1 checked on subsequent bars using OHLC
 */
export function runZeroLookaheadBacktest(params: {
  symbol: string;
  exchange: string;
  strategyName: BacktestStrategyId;
  candles: OhlcvCandle[];
  dataStatus: CandleDataStatus;
  initialCapitalInr: number;
  slippageBps?: number;
  riskPerTradePct?: number;
  tickSize?: number;
}): BacktestReport {
  const {
    symbol,
    exchange,
    strategyName,
    candles,
    dataStatus,
    initialCapitalInr,
    slippageBps = 10,
    riskPerTradePct = 1.5,
    tickSize = 0.05,
  } = params;

  const disclaimer =
    "Backtested performance is historical/simulated and never guarantees future returns.";

  if (candles.length < 60) {
    return {
      symbol,
      exchange,
      strategyName,
      dataStatus,
      initialCapitalInr,
      finalCapitalInr: initialCapitalInr,
      totalReturnPct: 0,
      cagrPct: 0,
      winRatePct: 0,
      profitFactor: 0,
      avgPnlInr: 0,
      maxDrawdownPct: 0,
      sharpeRatio: 0,
      sortinoRatio: 0,
      totalTrades: 0,
      exposurePct: 0,
      totalChargesInr: 0,
      inSampleReturnPct: 0,
      outOfSampleReturnPct: 0,
      monteCarloP95DdPct: 0,
      trades: [],
      equityCurve: [],
      disclaimer,
    };
  }

  let cash = initialCapitalInr;
  let peakEquity = initialCapitalInr;
  let maxDrawdownPct = 0;
  let totalChargesInr = 0;
  let barsInMarket = 0;

  let openPos: {
    entryDate: string;
    entryPrice: number;
    qty: number;
    stopLoss: number;
    target1: number;
    entryCharges: number;
  } | null = null;

  const trades: BacktestTrade[] = [];
  const equityCurve: Array<{ date: string; equity: number }> = [];
  const dailyReturns: number[] = [];
  let prevEquity = initialCapitalInr;

  const slipMult = slippageBps / 10000;
  const splitIdx = Math.floor(candles.length * 0.7);
  let equityAtSplit = initialCapitalInr;

  for (let i = 50; i < candles.length - 1; i++) {
    const bar = candles[i]!;
    const nextBar = candles[i + 1]!;

    // 1. Check stop-loss / target on current bar if position is open
    if (openPos) {
      barsInMarket += 1;
      let exitPrice: number | null = null;
      let exitReason: BacktestTrade["exitReason"] = "STRATEGY_EXIT";

      if (bar.low <= openPos.stopLoss) {
        exitPrice = roundToTick(openPos.stopLoss * (1 - slipMult), tickSize);
        exitReason = "STOP_LOSS";
      } else if (bar.high >= openPos.target1) {
        exitPrice = roundToTick(openPos.target1 * (1 - slipMult), tickSize);
        exitReason = "TARGET_1";
      } else {
        const sig = evaluateSignalAtBar(strategyName, candles.slice(0, i + 1));
        if (sig === "SELL") {
          exitPrice = roundToTick(nextBar.open * (1 - slipMult), tickSize);
          exitReason = "STRATEGY_EXIT";
        }
      }

      if (exitPrice !== null) {
        const exitValue = exitPrice * openPos.qty;
        const exitCharges = estimateNseEquityCharges(exitValue);
        const totalTradeCharges = Number(
          (openPos.entryCharges + exitCharges).toFixed(2),
        );
        const grossPnlInr = Number(
          ((exitPrice - openPos.entryPrice) * openPos.qty).toFixed(2),
        );
        const netPnlInr = Number((grossPnlInr - totalTradeCharges).toFixed(2));
        cash += exitValue - exitCharges;
        totalChargesInr += totalTradeCharges;
        trades.push({
          entryDate: openPos.entryDate,
          exitDate: bar.timestampUtc,
          entryPrice: openPos.entryPrice,
          exitPrice,
          qty: openPos.qty,
          grossPnlInr,
          chargesInr: totalTradeCharges,
          netPnlInr,
          exitReason,
        });
        openPos = null;
      }
    } else {
      // 2. Evaluate entry strictly on candles[0..i], fill at nextBar.open (zero look-ahead)
      const sig = evaluateSignalAtBar(strategyName, candles.slice(0, i + 1));
      if (sig === "BUY") {
        const ind = computeIndicatorSnapshot(candles.slice(0, i + 1));
        if (ind && ind.atr14 > 0) {
          const fillPrice = roundToTick(nextBar.open * (1 + slipMult), tickSize);
          const stopDist = Math.max(ind.atr14 * 1.5, fillPrice * 0.01);
          const stopLoss = roundToTick(fillPrice - stopDist, tickSize);
          const target1 = roundToTick(fillPrice + stopDist * 1.8, tickSize);
          const riskBudget = (cash * riskPerTradePct) / 100;
          const qtyByRisk = Math.floor(riskBudget / Math.max(0.05, fillPrice - stopLoss));
          const qtyByCash = Math.floor((cash * 0.95) / fillPrice);
          const qty = Math.min(qtyByRisk, qtyByCash);

          if (qty >= 1) {
            const entryValue = qty * fillPrice;
            const entryCharges = estimateNseEquityCharges(entryValue);
            if (cash >= entryValue + entryCharges) {
              cash -= entryValue + entryCharges;
              openPos = {
                entryDate: nextBar.timestampUtc,
                entryPrice: fillPrice,
                qty,
                stopLoss,
                target1,
                entryCharges,
              };
            }
          }
        }
      }
    }

    const markToMarket = openPos ? openPos.qty * bar.close : 0;
    const equity = Number((cash + markToMarket).toFixed(2));
    if (equity > peakEquity) peakEquity = equity;
    const dd = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
    if (dd > maxDrawdownPct) maxDrawdownPct = dd;

    if (prevEquity > 0) {
      dailyReturns.push((equity - prevEquity) / prevEquity);
    }
    prevEquity = equity;
    if (i === splitIdx) equityAtSplit = equity;

    equityCurve.push({
      date: bar.timestampUtc.slice(0, 10),
      equity,
    });
  }

  // Close any open position at final bar close
  const finalBar = candles[candles.length - 1]!;
  if (openPos) {
    const exitPrice = roundToTick(finalBar.close * (1 - slipMult), tickSize);
    const exitValue = exitPrice * openPos.qty;
    const exitCharges = estimateNseEquityCharges(exitValue);
    const totalTradeCharges = Number(
      (openPos.entryCharges + exitCharges).toFixed(2),
    );
    const grossPnlInr = Number(
      ((exitPrice - openPos.entryPrice) * openPos.qty).toFixed(2),
    );
    const netPnlInr = Number((grossPnlInr - totalTradeCharges).toFixed(2));
    cash += exitValue - exitCharges;
    totalChargesInr += totalTradeCharges;
    trades.push({
      entryDate: openPos.entryDate,
      exitDate: finalBar.timestampUtc,
      entryPrice: openPos.entryPrice,
      exitPrice,
      qty: openPos.qty,
      grossPnlInr,
      chargesInr: totalTradeCharges,
      netPnlInr,
      exitReason: "END_OF_DATA",
    });
    openPos = null;
  }

  const finalCapitalInr = Number(cash.toFixed(2));
  const totalReturnPct = Number(
    (((finalCapitalInr - initialCapitalInr) / initialCapitalInr) * 100).toFixed(
      2,
    ),
  );

  const years = Math.max(1 / 252, (candles.length - 50) / 252);
  const cagrPct =
    finalCapitalInr > 0 && initialCapitalInr > 0
      ? Number(
          (((finalCapitalInr / initialCapitalInr) ** (1 / years) - 1) * 100).toFixed(
            2,
          ),
        )
      : 0;

  const wins = trades.filter((t) => t.netPnlInr > 0);
  const losses = trades.filter((t) => t.netPnlInr <= 0);
  const winRatePct =
    trades.length > 0
      ? Number(((wins.length / trades.length) * 100).toFixed(2))
      : 0;
  const grossWin = wins.reduce((s, t) => s + t.netPnlInr, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnlInr, 0));
  const profitFactor =
    grossLoss > 0
      ? Number((grossWin / grossLoss).toFixed(2))
      : grossWin > 0
        ? 99
        : 0;
  const avgPnlInr =
    trades.length > 0
      ? Number(
          (
            trades.reduce((s, t) => s + t.netPnlInr, 0) / trades.length
          ).toFixed(2),
        )
      : 0;

  const meanRet =
    dailyReturns.length > 0
      ? dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length
      : 0;
  const stdRet =
    dailyReturns.length > 1
      ? Math.sqrt(
          dailyReturns.reduce((s, r) => s + (r - meanRet) ** 2, 0) /
            dailyReturns.length,
        )
      : 0;
  const downReturns = dailyReturns.filter((r) => r < 0);
  const downDev =
    downReturns.length > 0
      ? Math.sqrt(
          downReturns.reduce((s, r) => s + r ** 2, 0) / dailyReturns.length,
        )
      : 0;

  const sharpeRatio =
    stdRet > 0
      ? Number(((meanRet / stdRet) * Math.sqrt(252)).toFixed(2))
      : 0;
  const sortinoRatio =
    downDev > 0
      ? Number(((meanRet / downDev) * Math.sqrt(252)).toFixed(2))
      : 0;

  const exposurePct = Number(
    ((barsInMarket / Math.max(1, candles.length - 50)) * 100).toFixed(2),
  );
  const inSampleReturnPct = Number(
    (((equityAtSplit - initialCapitalInr) / initialCapitalInr) * 100).toFixed(2),
  );
  const outOfSampleReturnPct =
    equityAtSplit > 0
      ? Number(
          (((finalCapitalInr - equityAtSplit) / equityAtSplit) * 100).toFixed(
            2,
          ),
        )
      : 0;

  const tradeReturnsPct = trades.map(
    (t) => (t.netPnlInr / Math.max(1, t.entryPrice * t.qty)) * 100,
  );
  const monteCarloP95DdPct =
    runDeterministicMonteCarloP95Drawdown(tradeReturnsPct);

  return {
    symbol,
    exchange,
    strategyName,
    dataStatus,
    initialCapitalInr,
    finalCapitalInr,
    totalReturnPct,
    cagrPct,
    winRatePct,
    profitFactor,
    avgPnlInr,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    sharpeRatio,
    sortinoRatio,
    totalTrades: trades.length,
    exposurePct,
    totalChargesInr: Number(totalChargesInr.toFixed(2)),
    inSampleReturnPct,
    outOfSampleReturnPct,
    monteCarloP95DdPct,
    trades,
    equityCurve,
    disclaimer,
  };
}
