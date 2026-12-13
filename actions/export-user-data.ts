import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Export all tenant-scoped user data (profile, risk limits, consents, signals, backtests, paper trades, subscriptions, and audit logs) as JSON for DPDP/compliance portability.",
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

    const consents = await db
      .select()
      .from(schema.userConsents)
      .where(eq(schema.userConsents.ownerEmail, ownerEmail));

    const signals = await db
      .select()
      .from(schema.signals)
      .where(eq(schema.signals.ownerEmail, ownerEmail))
      .orderBy(desc(schema.signals.createdAt))
      .limit(100);

    const backtests = await db
      .select()
      .from(schema.backtests)
      .where(eq(schema.backtests.ownerEmail, ownerEmail))
      .orderBy(desc(schema.backtests.createdAt))
      .limit(50);

    const paperOrders = await db
      .select()
      .from(schema.paperOrders)
      .where(eq(schema.paperOrders.ownerEmail, ownerEmail))
      .orderBy(desc(schema.paperOrders.createdAt))
      .limit(100);

    const [subscription] = await db
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.ownerEmail, ownerEmail))
      .limit(1);

    const auditLogs = await db
      .select()
      .from(schema.auditLogs)
      .where(eq(schema.auditLogs.ownerEmail, ownerEmail))
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(200);

    return {
      exportedAt: new Date().toISOString(),
      ownerEmail,
      profile: profile ?? null,
      riskProfile: riskProfile ?? null,
      consents,
      signals,
      backtests,
      paperOrders,
      subscription: subscription ?? null,
      auditLogs,
    };
  },
});
