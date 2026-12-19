import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { generateTradeDecision } from "../server/lib/decision-engine.js";
import type { CandleDataStatus } from "../server/lib/quant/types.js";

export default defineAction({
  description:
    "Run the deterministic Phase 2 Quantitative Analysis & Independent Risk Engine on an instrument's stored OHLCV candles and persist the structured decision.",
  schema: z.object({
    instrumentId: z.string().min(1).describe("Instrument ID from registry"),
    timeframe: z.enum(["1d", "15m", "5m", "1m"]).default("1d"),
    userHoldsInstrument: z.boolean().default(false),
  }),
  run: async ({ instrumentId, timeframe, userHoldsInstrument }) => {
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
      .limit(250);
    candles.reverse();

    const latestStatus = (candles[candles.length - 1]?.dataStatus ??
      "HISTORICAL") as CandleDataStatus;

    const decision = generateTradeDecision({
      symbol: instrument.symbol,
      exchange: instrument.exchange,
      tickSize: instrument.tickSize,
      lotSize: instrument.lotSize,
      candles: candles.map((c) => ({
        timestampUtc: c.timestampUtc,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      })),
      dataStatus: latestStatus,
      userHoldsInstrument,
      riskLimits: {
        capitalAllocatedInr: profile?.capitalAllocatedInr ?? 100000,
        maxRiskPerTradePct: riskProfile?.maxRiskPerTradePct ?? 1.0,
        maxDailyLossInr: riskProfile?.maxDailyLossInr ?? 2000,
        maxPositionSizePct: riskProfile?.maxPositionSizePct ?? 15.0,
        maxOrderValueInr: riskProfile?.maxOrderValueInr ?? 50000,
        maxSimultaneousPositions: riskProfile?.maxSimultaneousPositions ?? 5,
        killSwitchActive: riskProfile?.killSwitchActive ?? false,
        dailyLockActive: riskProfile?.dailyLockActive ?? false,
      },
    });

    const now = new Date().toISOString();
    const signalId = crypto.randomUUID();

    await db.insert(schema.signals).values({
      id: signalId,
      ownerEmail,
      orgId,
      instrumentId: instrument.id,
      symbol: decision.symbol,
      exchange: decision.exchange,
      decision: decision.decision,
      sellActionType: decision.sellActionType,
      strategyName: decision.strategyName,
      strategyVersion: decision.strategyVersion,
      marketRegime: decision.marketRegime,
      currentPrice: decision.currentPrice,
      entryMin: decision.entryMin,
      entryMax: decision.entryMax,
      stopLoss: decision.stopLoss,
      target1: decision.target1,
      target2: decision.target2,
      suggestedQty: decision.suggestedQty,
      riskRewardRatio: decision.riskRewardRatio,
      estimatedChargesInr: decision.estimatedChargesInr,
      indicatorsJson: JSON.stringify(decision.indicators ?? {}),
      reasonsJson: JSON.stringify(decision.reasons),
      riskWarningsJson: JSON.stringify(decision.riskWarnings),
      dataStatus: decision.dataStatus,
      dataTimestamp: decision.dataTimestamp,
      expiresAt: decision.expiresAt,
      createdAt: now,
    });

    await db.insert(schema.auditLogs).values({
      id: crypto.randomUUID(),
      ownerEmail,
      orgId,
      action: "SIGNAL_GENERATED",
      entityType: "signal",
      entityId: signalId,
      metadataJson: JSON.stringify({
        symbol: decision.symbol,
        decision: decision.decision,
        strategy: decision.strategyName,
        dataStatus: decision.dataStatus,
      }),
      createdAt: now,
    });

    if (decision.decision === "BUY" || decision.decision === "SELL") {
      const dedupeKey = `${decision.symbol}:${decision.decision}:${decision.dataTimestamp.slice(0, 10)}`;
      const [existingNotif] = await db
        .select({ id: schema.notifications.id })
        .from(schema.notifications)
        .where(
          and(
            eq(schema.notifications.ownerEmail, ownerEmail),
            eq(schema.notifications.dedupeKey, dedupeKey),
          ),
        )
        .limit(1);

      if (!existingNotif) {
        const title = `${decision.decision} OPPORTUNITY — ${decision.symbol}`;
        const body = [
          `Exchange: ${decision.exchange} | Signal: ${decision.decision}`,
          `Entry: ₹${decision.entryMin}–₹${decision.entryMax} | SL: ₹${decision.stopLoss} | T1: ₹${decision.target1} | T2: ₹${decision.target2}`,
          `Qty: ${decision.suggestedQty} shares | R:R 1:${decision.riskRewardRatio} | Data: ${decision.dataStatus}`,
          `Reason: ${decision.reasons.slice(0, 2).join("; ")}`,
        ].join("\n");

        await db.insert(schema.notifications).values({
          id: crypto.randomUUID(),
          ownerEmail,
          orgId,
          category: "SIGNAL",
          title,
          body,
          symbol: decision.symbol,
          dataStatus: decision.dataStatus,
          dedupeKey,
          isRead: false,
          createdAt: now,
        });
      }
    }

    return {
      id: signalId,
      ...decision,
    };
  },
});
