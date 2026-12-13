import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { CORE_INDIAN_INSTRUMENTS } from "../server/lib/nse-instruments-seed.js";

export default defineAction({
  description:
    "Idempotently populate the NSE/BSE instrument master registry with core benchmarks and liquid NIFTY 50 equities (metadata only, no prices).",
  schema: z.object({}),
  run: async () => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const now = new Date().toISOString();
    let inserted = 0;
    let updated = 0;

    for (const item of CORE_INDIAN_INSTRUMENTS) {
      const [existing] = await db
        .select({ id: schema.instruments.id })
        .from(schema.instruments)
        .where(
          and(
            eq(schema.instruments.exchange, item.exchange),
            eq(schema.instruments.symbol, item.symbol),
          ),
        )
        .limit(1);

      if (existing) {
        await db
          .update(schema.instruments)
          .set({
            isin: item.isin,
            name: item.name,
            segment: item.segment,
            sector: item.sector,
            indexMembership: item.indexMembership,
            tickSize: item.tickSize,
            lotSize: item.lotSize,
            isActive: true,
            updatedAt: now,
          })
          .where(eq(schema.instruments.id, existing.id));
        updated += 1;
      } else {
        await db.insert(schema.instruments).values({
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
        });
        inserted += 1;
      }
    }

    return {
      inserted,
      updated,
      total: CORE_INDIAN_INSTRUMENTS.length,
    };
  },
});
