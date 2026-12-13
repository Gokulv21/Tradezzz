import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { getIndianMarketStatus } from "../server/lib/market-session.js";

export default defineAction({
  description:
    "Get system health, database status, market session status, and immutable audit logs for the authenticated tenant.",
  schema: z.object({
    limit: z.number().int().min(1).max(100).default(30),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ limit }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    let dbHealthy = false;
    try {
      await db.execute(sql`SELECT 1`);
      dbHealthy = true;
    } catch {
      dbHealthy = false;
    }

    const auditLogs = await db
      .select()
      .from(schema.auditLogs)
      .where(eq(schema.auditLogs.ownerEmail, ownerEmail))
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(limit);

    const market = getIndianMarketStatus(new Date(), "UNAVAILABLE");

    return {
      dbHealthy,
      marketTimezone: market.timezone,
      marketSession: market.sessionLabel,
      istTime: market.istTime,
      auditLogs,
    };
  },
});
