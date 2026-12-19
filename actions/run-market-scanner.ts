import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { generateTradeDecision } from "../server/lib/decision-engine.js";
import type { CandleDataStatus } from "../server/lib/quant/types.js";

export default defineAction({
  description:
    "Scan all active EQ instruments in the registry against stored OHLCV candles, strategy modules, and independent risk limits.",
  schema: z.object({
    timeframe: z.enum(["1d", "15m", "5m", "1m"]).default("1d"),
    limit: z.number().int().min(1).max(50).default(30),
  }),
  run: async ({ timeframe, limit }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const [profile] = await db
      .select()
      .from(schema.userProfiles)
      .where(eq(schema.userProfiles.ownerEmail, ownerEmail))
      .limit(1);

    const [riskProfile] = await db
      .select()
      .from(schema.riskProfiles)
      .where(eq(schema.riskProfiles.ownerEmail, ownerEmail))
      .limit(1);

    const instruments = await db
      .select()
      .from(schema.instruments)
      .where(
        and(
          eq(schema.instruments.isActive, true),
          eq(schema.instruments.segment, "EQ"),
        ),
      )
      .limit(limit);

    const riskLimits = {
      capitalAllocatedInr: profile?.capitalAllocatedInr ?? 100000,
      maxRiskPerTradePct: riskProfile?.maxRiskPerTradePct ?? 1.0,
      maxDailyLossInr: riskProfile?.maxDailyLossInr ?? 2000,
      maxPositionSizePct: riskProfile?.maxPositionSizePct ?? 15.0,
      maxOrderValueInr: riskProfile?.maxOrderValueInr ?? 50000,
      maxSimultaneousPositions: riskProfile?.maxSimultaneousPositions ?? 5,
      killSwitchActive: riskProfile?.killSwitchActive ?? false,
      dailyLockActive: riskProfile?.dailyLockActive ?? false,
    };

    const results = [];
    for (const inst of instruments) {
      const candles = await db
        .select()
        .from(schema.historicalCandles)
        .where(
          and(
            eq(schema.historicalCandles.instrumentId, inst.id),
            eq(schema.historicalCandles.timeframe, timeframe),
          ),
        )
        .orderBy(desc(schema.historicalCandles.timestampUtc))
        .limit(250);
      candles.reverse();

      if (candles.length === 0) continue;

      const status = (candles[candles.length - 1]?.dataStatus ??
        "HISTORICAL") as CandleDataStatus;

      const decision = generateTradeDecision({
        symbol: inst.symbol,
        exchange: inst.exchange,
        tickSize: inst.tickSize,
        lotSize: inst.lotSize,
        candles: candles.map((c) => ({
          timestampUtc: c.timestampUtc,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
          volume: c.volume,
        })),
        dataStatus: status,
        riskLimits,
      });

      results.push({
        instrumentId: inst.id,
        candleCount: candles.length,
        ...decision,
      });
    }

    return {
      scannedCount: results.length,
      results,
    };
  },
});
