import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { CORE_INDIAN_INSTRUMENTS } from "../server/lib/nse-instruments-seed.js";
import { fetchYahooCandles } from "../server/lib/yahoo-market-data.js";

export default defineAction({
  description:
    "Sync free NSE/BSE OHLCV candles from Yahoo Finance (.NS/.BO) for active instruments. Auto-seeds core Indian instruments if the registry is empty.",
  schema: z.object({
    instrumentIds: z.array(z.string()).optional(),
    timeframe: z.enum(["1d", "15m", "5m", "1m"]).default("1d"),
    limit: z.number().int().min(1).max(30).default(10),
  }),
  run: async ({ instrumentIds, timeframe, limit }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const now = new Date().toISOString();

    let instruments = await db
      .select()
      .from(schema.instruments)
      .where(
        and(
          eq(schema.instruments.isActive, true),
          eq(schema.instruments.segment, "EQ"),
        ),
      )
      .limit(limit);

    if (instruments.length === 0) {
      for (const item of CORE_INDIAN_INSTRUMENTS) {
        await db
          .insert(schema.instruments)
          .values({
            id: crypto.randomUUID(),
            symbol: item.symbol,
            exchange: item.exchange,
            isin: item.isin,
            name: item.name,
            segment: item.segment,
            sector: item.sector,
            indexMembership: item.indexMembership,
            tickSize: item.tickSize,
            lotSize: item.lotSize,
            isActive: true,
            dataSource: "NSE_MASTER_REGISTRY",
            updatedAt: now,
          })
          .onConflictDoNothing();
      }
      instruments = await db
        .select()
        .from(schema.instruments)
        .where(
          and(
            eq(schema.instruments.isActive, true),
            eq(schema.instruments.segment, "EQ"),
          ),
        )
        .limit(limit);
    }

    const targets =
      instrumentIds && instrumentIds.length > 0
        ? instruments.filter((i) => instrumentIds.includes(i.id))
        : instruments;

    let syncedInstruments = 0;
    let totalCandlesInserted = 0;
    const failures: Array<{ symbol: string; error: string }> = [];

    for (const inst of targets) {
      try {
        const { candles } = await fetchYahooCandles({
          symbol: inst.symbol,
          exchange: inst.exchange,
          timeframe,
        });
        if (candles.length === 0) {
          failures.push({ symbol: inst.symbol, error: "No candles returned" });
          continue;
        }

        const existingRows = await db
          .select({ timestampUtc: schema.historicalCandles.timestampUtc })
          .from(schema.historicalCandles)
          .where(
            and(
              eq(schema.historicalCandles.instrumentId, inst.id),
              eq(schema.historicalCandles.timeframe, timeframe),
            ),
          );
        const existingSet = new Set(existingRows.map((r) => r.timestampUtc));

        const newRows = candles
          .filter((c) => !existingSet.has(c.timestampUtc))
          .map((c) => ({
            id: crypto.randomUUID(),
            instrumentId: inst.id,
            timeframe,
            timestampUtc: c.timestampUtc,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            volume: c.volume,
            dataStatus: "DELAYED" as const,
            source: "YAHOO_FINANCE",
            createdAt: now,
          }));

        if (newRows.length > 0) {
          // Batch insert in chunks of 100 to stay well within SQLite/Postgres parameter limits.
          for (let i = 0; i < newRows.length; i += 100) {
            await db
              .insert(schema.historicalCandles)
              .values(newRows.slice(i, i + 100));
          }
          totalCandlesInserted += newRows.length;
        }
        syncedInstruments += 1;
      } catch (err) {
        failures.push({
          symbol: inst.symbol,
          error: err instanceof Error ? err.message : "Sync failed",
        });
      }
    }

    return {
      syncedInstruments,
      totalCandlesInserted,
      timeframe,
      failures,
    };
  },
});
