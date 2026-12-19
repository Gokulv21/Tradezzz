import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Export all tenant-scoped profile, risk, consent, notification, signal, backtest, paper trading, broker, billing, subscription, and audit data as JSON for portability.",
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
      .orderBy(desc(schema.signals.createdAt));

    const backtests = await db
      .select()
      .from(schema.backtests)
      .where(eq(schema.backtests.ownerEmail, ownerEmail))
      .orderBy(desc(schema.backtests.createdAt));

    const paperOrders = await db
      .select()
      .from(schema.paperOrders)
      .where(eq(schema.paperOrders.ownerEmail, ownerEmail))
      .orderBy(desc(schema.paperOrders.createdAt));

    const [paperAccount] = await db
      .select()
      .from(schema.paperAccounts)
      .where(eq(schema.paperAccounts.ownerEmail, ownerEmail))
      .limit(1);

    const paperPositions = await db
      .select()
      .from(schema.paperPositions)
      .where(eq(schema.paperPositions.ownerEmail, ownerEmail));

    const notifications = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.ownerEmail, ownerEmail))
      .orderBy(desc(schema.notifications.createdAt));

    const brokerConnections = await db
      .select({
        id: schema.brokerConnections.id,
        brokerCode: schema.brokerConnections.brokerCode,
        displayName: schema.brokerConnections.displayName,
        status: schema.brokerConnections.status,
        permissionScope: schema.brokerConnections.permissionScope,
        lastSyncAt: schema.brokerConnections.lastSyncAt,
        expiresAt: schema.brokerConnections.expiresAt,
        createdAt: schema.brokerConnections.createdAt,
      })
      .from(schema.brokerConnections)
      .where(eq(schema.brokerConnections.ownerEmail, ownerEmail));

    const brokerHoldings = await db
      .select()
      .from(schema.portfolioHoldings)
      .where(eq(schema.portfolioHoldings.ownerEmail, ownerEmail));

    const executionOrders = await db
      .select()
      .from(schema.executionOrders)
      .where(eq(schema.executionOrders.ownerEmail, ownerEmail))
      .orderBy(desc(schema.executionOrders.createdAt));

    const billingRecords = await db
      .select()
      .from(schema.billingRecords)
      .where(eq(schema.billingRecords.ownerEmail, ownerEmail))
      .orderBy(desc(schema.billingRecords.createdAt));

    const [subscription] = await db
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.ownerEmail, ownerEmail))
      .limit(1);

    const auditLogs = await db
      .select()
      .from(schema.auditLogs)
      .where(eq(schema.auditLogs.ownerEmail, ownerEmail))
      .orderBy(desc(schema.auditLogs.createdAt));

    return {
      exportedAt: new Date().toISOString(),
      ownerEmail,
      profile: profile ?? null,
      riskProfile: riskProfile ?? null,
      consents,
      notifications,
      signals,
      backtests,
      paperAccount: paperAccount ?? null,
      paperPositions,
      paperOrders,
      brokerConnections,
      brokerHoldings,
      executionOrders,
      billingRecords,
      subscription: subscription ?? null,
      auditLogs,
    };
  },
});
