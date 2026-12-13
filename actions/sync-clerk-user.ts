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
    "Link the authenticated Clerk user ID to the user's Tradezzz subscription record.",
  schema: z.object({
    clerkUserId: z.string().min(3).describe("Clerk user ID (user_...)"),
    email: z.string().default("").describe("Primary email from Clerk"),
    fullName: z.string().default("").describe("Full name from Clerk"),
  }),
  run: async ({ clerkUserId }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    const now = new Date().toISOString();
    const db = getDb();
    const ref = `clerk:${clerkUserId}`;

    const [existing] = await db
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.ownerEmail, ownerEmail))
      .limit(1);

    if (existing) {
      await db
        .update(schema.subscriptions)
        .set({ pocketbaseUserId: ref, updatedAt: now })
        .where(eq(schema.subscriptions.id, existing.id));
    } else {
      await db.insert(schema.subscriptions).values({
        id: crypto.randomUUID(),
        ownerEmail,
        orgId,
        planCode: "FREE",
        status: "ACTIVE",
        billingCycle: "MONTHLY",
        gateway: "NONE",
        pocketbaseUserId: ref,
        createdAt: now,
        updatedAt: now,
      });
    }

    return { synced: true, clerkUserId };
  },
});
