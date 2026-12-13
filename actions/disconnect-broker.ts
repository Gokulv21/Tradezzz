import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Disconnect a broker account, revoke its local tokenRef, and record an audit log entry.",
  schema: z.object({
    brokerCode: z.enum(["ZERODHA_KITE", "UPSTOX", "ANGEL_ONE", "DHAN"]),
  }),
  run: async ({ brokerCode }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    const now = new Date().toISOString();
    const db = getDb();

    await db
      .update(schema.brokerConnections)
      .set({
        status: "DISCONNECTED",
        tokenRef: "",
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.brokerConnections.ownerEmail, ownerEmail),
          eq(schema.brokerConnections.brokerCode, brokerCode),
        ),
      );

    await db.insert(schema.auditLogs).values({
      id: crypto.randomUUID(),
      ownerEmail,
      orgId,
      action: "BROKER_DISCONNECTED",
      entityType: "broker_connection",
      entityId: brokerCode,
      metadataJson: JSON.stringify({ brokerCode }),
      createdAt: now,
    });

    return { disconnected: true, brokerCode };
  },
});
