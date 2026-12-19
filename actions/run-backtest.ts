import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { runZeroLookaheadBacktest } from "../server/lib/backtest-engine.js";
import type { CandleDataStatus } from "../server/lib/quant/types.js";

export default defineAction({
  description:
    "Run a zero-lookahead historical/walk-forward backtest on an instrument's stored OHLCV candles and persist the report.",
  schema: z.object({
    instrumentId: z.string().min(1).describe("Instrument ID from registry"),
    strategyName: z
      .enum([
        "MULTI_STRATEGY_CONSENSUS",
        "TREND_EMA_ADX",
        "MOMENTUM_RSI_ROC",
        "BREAKOUT_DONCHIAN_VOL",
        "MEAN_REV_BB_RSI",
      ])
      .default("MULTI_STRATEGY_CONSENSUS"),
    timeframe: z.enum(["1d", "15m", "5m", "1m"]).default("1d"),
    initialCapitalInr: z.number().min(10000).default(100000),
    slippageBps: z.number().min(0).max(100).default(10),
  }),
  run: async ({
    instrumentId,
    strategyName,
    timeframe,
    initialCapitalInr,
    slippageBps,
  }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    const db = getDb();

    const [instrument] = await db
      .select()
      .from(schema.instruments)
      .where(eq(schema.instruments.id, instrumentId))
      .limit(1);
    if (!instrument) {
      fail("Instrument not found", { errorCode: "NOT_FOUND", statusCode: 404 });
    }

    const candles = await db
      .select()
      .from(schema.historicalCandles)
      .where(
        and(
          eq(schema.historicalCandles.instrumentId, instrumentId),
          eq(schema.historicalCandles.timeframe, timeframe),
        ),
      )
      .orderBy(desc(schema.historicalCandles.timestampUtc))
      .limit(1000);
    candles.reverse();

    if (candles.length < 60) {
      fail(
        `At least 60 candles are required for backtesting (found ${candles.length}).`,
        { errorCode: "INSUFFICIENT_CANDLES", statusCode: 400 },
      );
    }

    const [riskProfile] = await db
      .select()
      .from(schema.riskProfiles)
      .where(eq(schema.riskProfiles.ownerEmail, ownerEmail))
      .limit(1);

    const dataStatus = (candles[candles.length - 1]?.dataStatus ??
      "HISTORICAL") as CandleDataStatus;

    const report = runZeroLookaheadBacktest({
      symbol: instrument.symbol,
      exchange: instrument.exchange,
      strategyName,
      candles: candles.map((c) => ({
        timestampUtc: c.timestampUtc,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      })),
      dataStatus,
      initialCapitalInr,
      slippageBps,
      riskPerTradePct: riskProfile?.maxRiskPerTradePct ?? 1.5,
      tickSize: instrument.tickSize,
    });

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await db.insert(schema.backtests).values({
      id,
      ownerEmail,
      orgId,
      instrumentId: instrument.id,
      symbol: report.symbol,
      exchange: report.exchange,
      strategyName: report.strategyName,
      timeframe,
      initialCapitalInr: report.initialCapitalInr,
      finalCapitalInr: report.finalCapitalInr,
      totalReturnPct: report.totalReturnPct,
      cagrPct: report.cagrPct,
      winRatePct: report.winRatePct,
      profitFactor: report.profitFactor,
      avgPnlInr: report.avgPnlInr,
      maxDrawdownPct: report.maxDrawdownPct,
      sharpeRatio: report.sharpeRatio,
      sortinoRatio: report.sortinoRatio,
      totalTrades: report.totalTrades,
      totalChargesInr: report.totalChargesInr,
      oosReturnPct: report.outOfSampleReturnPct,
      monteCarloP95DdPct: report.monteCarloP95DdPct,
      dataStatus: report.dataStatus,
      reportJson: JSON.stringify({
        inSampleReturnPct: report.inSampleReturnPct,
        exposurePct: report.exposurePct,
        trades: report.trades.slice(-30),
      }),
      createdAt: now,
    });

    await db.insert(schema.auditLogs).values({
      id: crypto.randomUUID(),
      ownerEmail,
      orgId,
      action: "BACKTEST_COMPLETED",
      entityType: "backtest",
      entityId: id,
      metadataJson: JSON.stringify({
        symbol: report.symbol,
        strategyName: report.strategyName,
        totalTrades: report.totalTrades,
        totalReturnPct: report.totalReturnPct,
      }),
      createdAt: now,
    });

    return { id, ...report };
  },
});
