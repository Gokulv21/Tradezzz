import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "List the authenticated user's in-app notifications and unread count.",
  schema: z.object({
    limit: z.number().int().min(1).max(100).default(30),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ limit }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const items = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.ownerEmail, ownerEmail))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(limit);

    const unreadCount = items.filter((n) => !n.isRead).length;
    return { items, unreadCount };
  },
});
