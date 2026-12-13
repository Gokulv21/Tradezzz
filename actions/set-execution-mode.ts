import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { evaluateExecutionModeSwitch } from "../server/lib/execution-guard.js";

export default defineAction({
  description:
    "Switch execution mode between Mode B (USER_CONFIRMED) and Mode C (AUTOMATED). Mode C requires explicit consent, order-capable broker, and compliance verification.",
  schema: z.object({
    targetMode: z.enum(["USER_CONFIRMED", "AUTOMATED"]),
    explicitConsent: z.boolean().default(false),
    algoEmpanelmentVerified: z.boolean().default(false),
    staticIpVerified: z.boolean().default(false),
  }),
  run: async ({
    targetMode,
    explicitConsent,
    algoEmpanelmentVerified,
    staticIpVerified,
  }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    const now = new Date().toISOString();
    const db = getDb();

    const [profile] = await db
      .select()
      .from(schema.userProfiles)
      .where(eq(schema.userProfiles.ownerEmail, ownerEmail))
      .limit(1);

    if (!profile) {
      fail("Complete onboarding first before changing execution mode.", {
        errorCode: "ONBOARDING_REQUIRED",
        statusCode: 400,
      });
    }

    const [riskProfile] = await db
      .select()
      .from(schema.riskProfiles)
      .where(eq(schema.riskProfiles.ownerEmail, ownerEmail))
      .limit(1);

    const brokers = await db
      .select()
      .from(schema.brokerConnections)
      .where(eq(schema.brokerConnections.ownerEmail, ownerEmail));

    const hasOrderCapableBroker = brokers.some(
      (b) => b.status === "ACTIVE" && b.permissionScope === "ORDER_PLACEMENT",
    );

    const gate = evaluateExecutionModeSwitch({
      targetMode,
      explicitConsent,
      hasOrderCapableBroker,
      algoEmpanelmentVerified,
      staticIpVerified,
      killSwitchActive: riskProfile?.killSwitchActive ?? false,
    });

    if (!gate.allowed) {
      fail(gate.reason ?? "Mode switch blocked by compliance guard.", {
        errorCode: "COMPLIANCE_GATE_BLOCKED",
        statusCode: 403,
      });
    }

    await db.transaction(async (tx) => {
      await tx
        .update(schema.userProfiles)
        .set({ executionMode: targetMode, updatedAt: now })
        .where(eq(schema.userProfiles.id, profile.id));

      if (targetMode === "AUTOMATED") {
        await tx.insert(schema.userConsents).values({
          id: crypto.randomUUID(),
          ownerEmail,
          orgId,
          consentType: "AUTOMATED_EXECUTION",
          version: "1.0",
          accepted: true,
          acceptedAt: now,
          contextNote: "Mode C automated execution enabled",
        });
      }

      await tx.insert(schema.auditLogs).values({
        id: crypto.randomUUID(),
        ownerEmail,
        orgId,
        action: "EXECUTION_MODE_CHANGED",
        entityType: "user_profile",
        entityId: profile.id,
        metadataJson: JSON.stringify({
          from: profile.executionMode,
          to: targetMode,
        }),
        createdAt: now,
      });
    });

    return { executionMode: targetMode };
  },
});
