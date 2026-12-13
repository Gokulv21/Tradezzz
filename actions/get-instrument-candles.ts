import { defineAction, fail } from "@agent-native/core/action";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Fetch normalized historical OHLCV candles for an instrument with explicit dataStatus and count.",
  schema: z.object({
    instrumentId: z.string().min(1).describe("Instrument ID"),
    timeframe: z
      .enum(["1d", "15m", "5m", "1m"])
      .default("1d")
      .describe("Candle timeframe"),
    limit: z.number().int().min(1).max(500).default(120),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ instrumentId, timeframe, limit }) => {
    const db = getDb();
    const [instrument] = await db
      .select()
      .from(schema.instruments)
      .where(eq(schema.instruments.id, instrumentId))
      .limit(1);

    if (!instrument) {
      fail("Instrument not found", { errorCode: "NOT_FOUND", statusCode: 404 });
    }

    const rows = await db
      .select()
      .from(schema.historicalCandles)
      .where(
        and(
          eq(schema.historicalCandles.instrumentId, instrumentId),
          eq(schema.historicalCandles.timeframe, timeframe),
        ),
      )
      .orderBy(asc(schema.historicalCandles.timestampUtc))
      .limit(limit);

    const latest = rows[rows.length - 1];
    return {
      instrument,
      candles: rows,
      count: rows.length,
      dataStatus: latest?.dataStatus ?? "UNAVAILABLE",
      latestTimestamp: latest?.timestampUtc ?? null,
    };
  },
});
