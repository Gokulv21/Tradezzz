import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { buildGroundedMentorReply } from "../server/lib/mentor-engine.js";

export default defineAction({
  description:
    "Ask the Personal AI Trading Mentor a question. Uses ONLY verified SQL signals, backtests, market session, and risk profile—never fabricates prices or guarantees returns.",
  schema: z.object({
    question: z
      .string()
      .min(2)
      .max(500)
      .describe("Question for the Personal Trading Mentor"),
  }),
  run: async ({ question }) => {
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

    const latestSignals = await db
      .select()
      .from(schema.signals)
      .where(eq(schema.signals.ownerEmail, ownerEmail))
      .orderBy(desc(schema.signals.createdAt))
      .limit(5);

    const latestBacktests = await db
      .select()
      .from(schema.backtests)
      .where(eq(schema.backtests.ownerEmail, ownerEmail))
      .orderBy(desc(schema.backtests.createdAt))
      .limit(3);

    return buildGroundedMentorReply({
      question,
      profile: profile ?? null,
      riskProfile: riskProfile ?? null,
      latestSignals,
      latestBacktests,
    });
  },
});
