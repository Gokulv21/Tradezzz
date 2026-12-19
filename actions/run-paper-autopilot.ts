import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { generateTradeDecision } from "../server/lib/decision-engine.js";
import { executePaperOrder } from "../server/lib/paper-order-service.js";
import type { CandleDataStatus } from "../server/lib/quant/types.js";
import syncYahooMarketData from "./sync-yahoo-market-data.js";

export default defineAction({
  description:
    "Run one full Auto-Pilot Paper Trading cycle: optionally syncs free Yahoo Finance (.NS) prices, exits open positions hitting Stop-Loss or Target, and enters risk-approved BUY signals automatically.",
  schema: z.object({
    syncLiveFirst: z.boolean().default(true),
    timeframe: z.enum(["1d", "15m", "5m"]).default("1d"),
    maxInstruments: z.number().int().min(1).max(20).default(10),
    maxNewEntries: z.number().int().min(1).max(5).default(2),
  }),
  run: async ({
    syncLiveFirst,
    timeframe,
    maxInstruments,
    maxNewEntries,
  }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    const db = getDb();
    const now = new Date().toISOString();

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

    if (riskProfile?.killSwitchActive) {
      fail("Auto-Pilot paused: Emergency Kill Switch is active.", {
        errorCode: "KILL_SWITCH_ACTIVE",
        statusCode: 403,
      });
    }

    // Auto-initialize virtual paper account for newbies if missing.
    let [account] = await db
      .select()
      .from(schema.paperAccounts)
      .where(eq(schema.paperAccounts.ownerEmail, ownerEmail))
      .limit(1);

    if (!account) {
      const startingCapitalInr = Math.max(
        10000,
        profile?.capitalAllocatedInr ?? 100000,
      );
      const [created] = await db
        .insert(schema.paperAccounts)
        .values({
          id: crypto.randomUUID(),
          ownerEmail,
          orgId,
          startingCapitalInr,
          cashBalanceInr: startingCapitalInr,
          realizedPnlInr: 0,
          totalChargesInr: 0,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      account = created;
    }

    let syncResult = null;
    if (syncLiveFirst) {
      syncResult = await syncYahooMarketData.run({
        timeframe,
        limit: maxInstruments,
      });
    }

    // 1. Monitor open positions for Stop-Loss or Target exits.
    const openPositions = (
      await db
        .select()
        .from(schema.paperPositions)
        .where(eq(schema.paperPositions.ownerEmail, ownerEmail))
    ).filter((p) => p.qty > 0);

    const exits: Array<{
      symbol: string;
      reason: "STOP_LOSS" | "TARGET";
      qty: number;
      fillPrice: number;
      realizedPnlInr: number;
    }> = [];

    const heldInstrumentIds = new Set(openPositions.map((p) => p.instrumentId));

    for (const pos of openPositions) {
      const [latestCandle] = await db
        .select()
        .from(schema.historicalCandles)
        .where(
          and(
            eq(schema.historicalCandles.instrumentId, pos.instrumentId),
            eq(schema.historicalCandles.timeframe, timeframe),
          ),
        )
        .orderBy(desc(schema.historicalCandles.timestampUtc))
        .limit(1);

      if (!latestCandle) continue;

      let exitReason: "STOP_LOSS" | "TARGET" | null = null;
      if (pos.stopLoss > 0 && latestCandle.close <= pos.stopLoss) {
        exitReason = "STOP_LOSS";
      } else if (pos.target1 > 0 && latestCandle.close >= pos.target1) {
        exitReason = "TARGET";
      }

      if (exitReason) {
        const res = await executePaperOrder({
          ownerEmail,
          orgId,
          instrumentId: pos.instrumentId,
          side: "SELL",
          qty: pos.qty,
          timeframe,
        });
        exits.push({
          symbol: pos.symbol,
          reason: exitReason,
          qty: pos.qty,
          fillPrice: res.fillPrice,
          realizedPnlInr: res.realizedPnlInr,
        });
        heldInstrumentIds.delete(pos.instrumentId);
      }
    }

    // Refresh account cash after exits before scanning new entries.
    const [freshAccount] = await db
      .select()
      .from(schema.paperAccounts)
      .where(eq(schema.paperAccounts.ownerEmail, ownerEmail))
      .limit(1);

    const availableCash = freshAccount?.cashBalanceInr ?? account?.cashBalanceInr ?? 0;
    const maxPositions = riskProfile?.maxSimultaneousPositions ?? 5;
    const entries: Array<{
      symbol: string;
      qty: number;
      fillPrice: number;
      stopLoss: number;
      target1: number;
    }> = [];
    const skipped: Array<{ symbol: string; reason: string }> = [];

    if (!riskProfile?.dailyLockActive && heldInstrumentIds.size < maxPositions) {
      const instruments = await db
        .select()
        .from(schema.instruments)
        .where(
          and(
            eq(schema.instruments.isActive, true),
            eq(schema.instruments.segment, "EQ"),
          ),
        )
        .limit(maxInstruments);

      const riskLimits = {
        capitalAllocatedInr: availableCash,
        maxRiskPerTradePct: riskProfile?.maxRiskPerTradePct ?? 1.0,
        maxDailyLossInr: riskProfile?.maxDailyLossInr ?? 2000,
        maxPositionSizePct: riskProfile?.maxPositionSizePct ?? 15.0,
        maxOrderValueInr: riskProfile?.maxOrderValueInr ?? 50000,
        maxSimultaneousPositions: maxPositions,
        killSwitchActive: riskProfile?.killSwitchActive ?? false,
        dailyLockActive: riskProfile?.dailyLockActive ?? false,
      };

      for (const inst of instruments) {
        if (entries.length >= maxNewEntries) break;
        if (heldInstrumentIds.size + entries.length >= maxPositions) break;
        if (heldInstrumentIds.has(inst.id)) continue;

        const candles = await db
          .select()
          .from(schema.historicalCandles)
          .where(
            and(
              eq(schema.historicalCandles.instrumentId, inst.id),
              eq(schema.historicalCandles.timeframe, timeframe),
            ),
          )
          .orderBy(asc(schema.historicalCandles.timestampUtc))
          .limit(250);

        if (candles.length < 30) {
          skipped.push({ symbol: inst.symbol, reason: "Insufficient candles" });
          continue;
        }

        const latestStatus = (candles[candles.length - 1]?.dataStatus ??
          "DELAYED") as CandleDataStatus;

        const decision = generateTradeDecision({
          symbol: inst.symbol,
          exchange: inst.exchange,
          dataStatus: latestStatus,
          candles: candles.map((c) => ({
            timestampUtc: c.timestampUtc,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            volume: c.volume,
          })),
          riskLimits,
          userHoldsInstrument: false,
          tickSize: inst.tickSize,
          lotSize: inst.lotSize,
        });

        if (decision.decision !== "BUY" || decision.suggestedQty < 1) {
          skipped.push({
            symbol: inst.symbol,
            reason:
              decision.reasons[0] ??
              decision.riskWarnings[0] ??
              `Decision was ${decision.decision}`,
          });
          continue;
        }

        try {
          const order = await executePaperOrder({
            ownerEmail,
            orgId,
            instrumentId: inst.id,
            side: "BUY",
            qty: decision.suggestedQty,
            stopLoss: decision.stopLoss,
            target1: decision.target1,
            timeframe,
          });
          entries.push({
            symbol: inst.symbol,
            qty: order.qty,
            fillPrice: order.fillPrice,
            stopLoss: decision.stopLoss,
            target1: decision.target1,
          });
          heldInstrumentIds.add(inst.id);
        } catch (err) {
          skipped.push({
            symbol: inst.symbol,
            reason: err instanceof Error ? err.message : "Order skipped",
          });
        }
      }
    }

    if (entries.length > 0 || exits.length > 0) {
      await db.insert(schema.notifications).values({
        id: crypto.randomUUID(),
        ownerEmail,
        orgId,
        category: "SIGNAL",
        title: `Auto-Pilot: ${entries.length} buy(s), ${exits.length} exit(s)`,
        body: `Executed ${entries.length} virtual BUY order(s) and ${exits.length} exit(s) using free Yahoo Finance NSE data.`,
        dataStatus: "DELAYED",
        isRead: false,
        createdAt: now,
      });
    }

    return {
      syncedInstruments: syncResult?.syncedInstruments ?? 0,
      exits,
      entries,
      skippedCount: skipped.length,
      ranAt: now,
    };
  },
});
