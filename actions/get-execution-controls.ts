import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Get the user's current execution mode (USER_CONFIRMED or AUTOMATED), kill-switch status, broker readiness, and real execution order history.",
  schema: z.object({}),
  http: { method: "GET" },
  readOnly: true,
  run: async () => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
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

    const brokers = await db
      .select({
        brokerCode: schema.brokerConnections.brokerCode,
        status: schema.brokerConnections.status,
        permissionScope: schema.brokerConnections.permissionScope,
      })
      .from(schema.brokerConnections)
      .where(eq(schema.brokerConnections.ownerEmail, ownerEmail));

    const orders = await db
      .select()
      .from(schema.executionOrders)
      .where(eq(schema.executionOrders.ownerEmail, ownerEmail))
      .orderBy(desc(schema.executionOrders.createdAt))
      .limit(30);

    return {
      executionMode: profile?.executionMode ?? "USER_CONFIRMED",
      killSwitchActive: riskProfile?.killSwitchActive ?? false,
      dailyLockActive: riskProfile?.dailyLockActive ?? false,
      hasOrderCapableBroker: brokers.some(
        (b) =>
          b.status === "ACTIVE" && b.permissionScope === "ORDER_PLACEMENT",
      ),
      brokers,
      orders,
    };
  },
});
