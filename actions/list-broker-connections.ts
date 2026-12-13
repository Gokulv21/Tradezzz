import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { INDIAN_BROKER_ADAPTERS } from "../server/lib/brokers/registry.js";

export default defineAction({
  description:
    "List supported Indian broker adapters (Zerodha Kite, Upstox, Angel One, Dhan) and the user's connection status (no tokens exposed).",
  schema: z.object({}),
  http: { method: "GET" },
  readOnly: true,
  run: async () => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const rows = await db
      .select({
        id: schema.brokerConnections.id,
        brokerCode: schema.brokerConnections.brokerCode,
        displayName: schema.brokerConnections.displayName,
        status: schema.brokerConnections.status,
        permissionScope: schema.brokerConnections.permissionScope,
        lastSyncAt: schema.brokerConnections.lastSyncAt,
        expiresAt: schema.brokerConnections.expiresAt,
      })
      .from(schema.brokerConnections)
      .where(eq(schema.brokerConnections.ownerEmail, ownerEmail));

    const byCode = new Map(rows.map((r) => [r.brokerCode, r]));
    const brokers = INDIAN_BROKER_ADAPTERS.map((adapter) => ({
      ...adapter,
      connection: byCode.get(adapter.code) ?? null,
    }));

    return { brokers };
  },
});
