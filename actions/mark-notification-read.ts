import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Mark one notification or all notifications for the user as read.",
  schema: z.object({
    id: z
      .string()
      .optional()
      .describe("Notification ID to mark read; omit to mark all read"),
  }),
  run: async ({ id }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    if (id) {
      await db
        .update(schema.notifications)
        .set({ isRead: true })
        .where(
          and(
            eq(schema.notifications.id, id),
            eq(schema.notifications.ownerEmail, ownerEmail),
          ),
        );
    } else {
      await db
        .update(schema.notifications)
        .set({ isRead: true })
        .where(eq(schema.notifications.ownerEmail, ownerEmail));
    }

    return { ok: true };
  },
});
