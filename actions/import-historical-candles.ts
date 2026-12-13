import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

const candleSchema = z.object({
  timestampUtc: z.string().min(10).describe("ISO 8601 UTC timestamp"),
  open: z.number().positive(),
  high: z.number().positive(),
  low: z.number().positive(),
  close: z.number().positive(),
  volume: z.number().int().min(0),
});

export default defineAction({
  description:
    "Import and validate normalized OHLCV candles for an instrument with explicit dataStatus (HISTORICAL, DELAYED, LIVE, or SIMULATED).",
  schema: z.object({
    instrumentId: z.string().min(1).describe("Instrument ID from registry"),
    timeframe: z
      .enum(["1d", "15m", "5m", "1m"])
      .default("1d")
      .describe("Candle timeframe"),
    dataStatus: z
      .enum(["HISTORICAL", "DELAYED", "LIVE", "SIMULATED"])
      .default("HISTORICAL")
      .describe("Explicit provenance status"),
    source: z
      .string()
      .min(2)
      .describe("Data source identifier (e.g. NSE_BHAVCOPY, KITE_HIST, SAMPLE_TEST)"),
    candles: z
      .array(candleSchema)
      .min(1)
      .max(1000)
      .describe("Validated OHLCV candles"),
  }),
  run: async ({ instrumentId, timeframe, dataStatus, source, candles }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const [instrument] = await db
      .select()
      .from(schema.instruments)
      .where(eq(schema.instruments.id, instrumentId))
      .limit(1);

    if (!instrument) {
      fail("Instrument not found", { errorCode: "NOT_FOUND", statusCode: 404 });
    }

    let inserted = 0;
    let skipped = 0;
    const now = new Date().toISOString();

    for (const c of candles) {
      if (
        c.high < Math.max(c.open, c.close) ||
        c.low > Math.min(c.open, c.close)
      ) {
        skipped += 1;
        continue;
      }

      const ts = new Date(c.timestampUtc);
      if (Number.isNaN(ts.getTime())) {
        skipped += 1;
        continue;
      }
      const isoTs = ts.toISOString();

      const [existing] = await db
        .select({ id: schema.historicalCandles.id })
        .from(schema.historicalCandles)
        .where(
          and(
            eq(schema.historicalCandles.instrumentId, instrumentId),
            eq(schema.historicalCandles.timeframe, timeframe),
            eq(schema.historicalCandles.timestampUtc, isoTs),
          ),
        )
        .limit(1);

      if (existing) {
        skipped += 1;
        continue;
      }

      await db.insert(schema.historicalCandles).values({
        id: crypto.randomUUID(),
        instrumentId,
        timeframe,
        timestampUtc: isoTs,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
        dataStatus,
        source,
        fetchedAt: now,
      });
      inserted += 1;
    }

    return {
      instrumentId,
      symbol: instrument.symbol,
      inserted,
      skipped,
      dataStatus,
    };
  },
});
