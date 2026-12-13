import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { SUBSCRIPTION_PLANS } from "../server/lib/subscription-plans.js";

export default defineAction({
  description:
    "Get the authenticated user's current subscription plan, billing history, and available INR plans.",
  schema: z.object({}),
  http: { method: "GET" },
  readOnly: true,
  run: async () => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const [subscription] = await db
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.ownerEmail, ownerEmail))
      .limit(1);

    const history = await db
      .select()
      .from(schema.billingRecords)
      .where(eq(schema.billingRecords.ownerEmail, ownerEmail))
      .orderBy(desc(schema.billingRecords.createdAt))
      .limit(20);

    return {
      ownerEmail,
      subscription: subscription ?? null,
      history,
      plans: SUBSCRIPTION_PLANS,
    };
  },
});
