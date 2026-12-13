import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "List the authenticated user's persisted quantitative trade decisions (signals) ordered most recent first.",
  schema: z.object({
    limit: z.number().int().min(1).max(100).default(25),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ limit }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const items = await db
      .select()
      .from(schema.signals)
      .where(eq(schema.signals.ownerEmail, ownerEmail))
      .orderBy(desc(schema.signals.createdAt))
      .limit(limit);

    return { items };
  },
});
