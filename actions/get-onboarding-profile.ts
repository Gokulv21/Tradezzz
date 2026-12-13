import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Fetch the authenticated user's onboarding profile, independent risk limits, and consent records.",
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
      .where(eq(schema.userConsents.ownerEmail, ownerEmail))
      .orderBy(desc(schema.userConsents.acceptedAt))
      .limit(20);

    return {
      ownerEmail,
      profile: profile ?? null,
      riskProfile: riskProfile ?? null,
      consents,
    };
  },
});
