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
    "Activate or deactivate the Emergency Kill Switch. Activating immediately blocks all orders and reverts executionMode to USER_CONFIRMED.",
  schema: z.object({
    active: z.boolean().describe("True to engage kill switch, false to release"),
  }),
  run: async ({ active }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    const now = new Date().toISOString();
    const db = getDb();

    return db.transaction(async (tx) => {
      const [riskProfile] = await tx
        .select()
        .from(schema.riskProfiles)
        .where(eq(schema.riskProfiles.ownerEmail, ownerEmail))
        .limit(1);

      if (!riskProfile) {
        fail("Complete onboarding & risk profile first.", { statusCode: 400 });
      }

      await tx
        .update(schema.riskProfiles)
        .set({ killSwitchActive: active, updatedAt: now })
        .where(eq(schema.riskProfiles.id, riskProfile.id));

      if (active) {
        await tx
          .update(schema.userProfiles)
          .set({ executionMode: "USER_CONFIRMED", updatedAt: now })
          .where(eq(schema.userProfiles.ownerEmail, ownerEmail));
      }

      await tx.insert(schema.auditLogs).values({
        id: crypto.randomUUID(),
        ownerEmail,
        orgId,
        action: active ? "KILL_SWITCH_ENGAGED" : "KILL_SWITCH_RELEASED",
        entityType: "risk_profile",
        entityId: riskProfile.id,
        metadataJson: JSON.stringify({ killSwitchActive: active }),
        createdAt: now,
      });

      return { killSwitchActive: active };
    });
  },
});
