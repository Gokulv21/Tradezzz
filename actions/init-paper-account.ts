import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Initialize or reset the user's isolated virtual paper trading account with virtual capital in INR.",
  schema: z.object({
    startingCapitalInr: z
      .number()
      .min(10000)
      .max(10000000)
      .default(100000)
      .describe("Virtual starting capital in INR"),
  }),
  run: async ({ startingCapitalInr }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    const now = new Date().toISOString();
    const db = getDb();

    return db.transaction(async (tx) => {
      await tx
        .delete(schema.paperPositions)
        .where(eq(schema.paperPositions.ownerEmail, ownerEmail));
      await tx
        .delete(schema.paperOrders)
        .where(eq(schema.paperOrders.ownerEmail, ownerEmail));

      const [existing] = await tx
        .select()
        .from(schema.paperAccounts)
        .where(eq(schema.paperAccounts.ownerEmail, ownerEmail))
        .limit(1);

      let account;
      if (existing) {
        const [updated] = await tx
          .update(schema.paperAccounts)
          .set({
            startingCapitalInr,
            cashBalanceInr: startingCapitalInr,
            realizedPnlInr: 0,
            totalChargesInr: 0,
            updatedAt: now,
          })
          .where(eq(schema.paperAccounts.id, existing.id))
          .returning();
        account = updated;
      } else {
        const [inserted] = await tx
          .insert(schema.paperAccounts)
          .values({
            id: crypto.randomUUID(),
            ownerEmail,
            orgId,
            startingCapitalInr,
            cashBalanceInr: startingCapitalInr,
            realizedPnlInr: 0,
            totalChargesInr: 0,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        account = inserted;
      }

      if (!account) {
        fail("Failed to initialize paper account", { statusCode: 500 });
      }

      await tx.insert(schema.auditLogs).values({
        id: crypto.randomUUID(),
        ownerEmail,
        orgId,
        action: "PAPER_ACCOUNT_INITIALIZED",
        entityType: "paper_account",
        entityId: account.id,
        metadataJson: JSON.stringify({ startingCapitalInr }),
        createdAt: now,
      });

      return { account };
    });
  },
});
