import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { SUBSCRIPTION_PLANS } from "../server/lib/subscription-plans.js";

export default defineAction({
  description:
    "Activate the Free Starter plan immediately or record a PENDING_PAYMENT intent for a paid INR plan (never fakes paid activation).",
  schema: z.object({
    planCode: z
      .enum(["FREE", "PRO_QUANT", "ELITE_AUTOMATION"])
      .describe("Target subscription plan code"),
    billingCycle: z
      .enum(["MONTHLY", "ANNUAL"])
      .default("MONTHLY")
      .describe("Billing cycle"),
  }),
  run: async ({ planCode, billingCycle }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const plan = SUBSCRIPTION_PLANS.find((p) => p.code === planCode);
    if (!plan) fail("Unknown plan code", { statusCode: 404 });

    const orgId = getRequestOrgId();
    const now = new Date().toISOString();
    const amountInr =
      billingCycle === "ANNUAL" ? plan.annualInr : plan.monthlyInr;
    const status = plan.requiresPaymentGateway ? "PENDING_PAYMENT" : "ACTIVE";
    const gateway = plan.requiresPaymentGateway ? "RAZORPAY_REQUIRED" : "NONE";

    const db = getDb();
    return db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(schema.subscriptions)
        .where(eq(schema.subscriptions.ownerEmail, ownerEmail))
        .limit(1);

      let sub;
      if (existing) {
        const [updated] = await tx
          .update(schema.subscriptions)
          .set({
            planCode,
            status,
            billingCycle,
            gateway,
            updatedAt: now,
          })
          .where(eq(schema.subscriptions.id, existing.id))
          .returning();
        sub = updated;
      } else {
        const [inserted] = await tx
          .insert(schema.subscriptions)
          .values({
            id: crypto.randomUUID(),
            ownerEmail,
            orgId,
            planCode,
            status,
            billingCycle,
            gateway,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        sub = inserted;
      }

      if (!sub) {
        fail("Failed to persist subscription", { statusCode: 500 });
      }

      await tx.insert(schema.billingRecords).values({
        id: crypto.randomUUID(),
        ownerEmail,
        orgId,
        subscriptionId: sub.id,
        planCode,
        amountInr,
        currency: "INR",
        status,
        gatewayRef: plan.requiresPaymentGateway
          ? "AWAITING_RAZORPAY_OR_STRIPE_CHECKOUT"
          : "FREE_TIER_ACTIVATION",
        createdAt: now,
      });

      await tx.insert(schema.auditLogs).values({
        id: crypto.randomUUID(),
        ownerEmail,
        orgId,
        action: "SUBSCRIPTION_PLAN_SELECTED",
        entityType: "subscription",
        entityId: sub.id,
        metadataJson: JSON.stringify({ planCode, billingCycle, status, amountInr }),
        createdAt: now,
      });

      return {
        subscription: sub,
        requiresCheckout: plan.requiresPaymentGateway,
        message: plan.requiresPaymentGateway
          ? `${plan.name} (₹${amountInr}) recorded as PENDING_PAYMENT. Connect Razorpay/Stripe checkout & verify SEBI compliance before charging users.`
          : "Free Starter plan activated.",
      };
    });
  },
});
