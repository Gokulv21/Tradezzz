import { defineAction } from "@agent-native/core/action";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "List verified NSE/BSE instruments from the master registry with optional exchange, segment, and symbol/name search.",
  schema: z.object({
    exchange: z
      .enum(["ALL", "NSE", "BSE"])
      .default("ALL")
      .describe("Filter by exchange"),
    segment: z
      .enum(["ALL", "EQ", "IDX"])
      .default("ALL")
      .describe("Filter by segment (EQ or IDX)"),
    query: z
      .string()
      .default("")
      .describe("Search by symbol, company name, or sector"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(200)
      .default(50)
      .describe("Maximum number of instruments to return"),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ exchange, segment, query, limit }) => {
    const db = getDb();
    const conditions = [eq(schema.instruments.isActive, true)];

    if (exchange !== "ALL") {
      conditions.push(eq(schema.instruments.exchange, exchange));
    }
    if (segment !== "ALL") {
      conditions.push(eq(schema.instruments.segment, segment));
    }
    const q = query.trim();
    if (q) {
      const pattern = `%${q}%`;
      const searchCond = or(
        ilike(schema.instruments.symbol, pattern),
        ilike(schema.instruments.name, pattern),
        ilike(schema.instruments.sector, pattern),
      );
      if (searchCond) conditions.push(searchCond);
    }

    const items = await db
      .select()
      .from(schema.instruments)
      .where(and(...conditions))
      .orderBy(asc(schema.instruments.segment), asc(schema.instruments.symbol))
      .limit(limit);

    return {
      items,
      count: items.length,
      dataStatus: "UNAVAILABLE" as const,
      note: "Instrument master metadata only. Live prices require a connected licensed or broker market-data feed.",
    };
  },
});
