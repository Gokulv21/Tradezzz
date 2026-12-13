import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { analyzePortfolioIntelligence } from "../server/lib/portfolio-intelligence.js";

export default defineAction({
  description:
    "Compute personalized portfolio intelligence (exposure, sector concentration, unrealized P&L, and risk insights) from synced broker holdings.",
  schema: z.object({}),
  http: { method: "GET" },
  readOnly: true,
  run: async () => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const holdings = await db
      .select()
      .from(schema.portfolioHoldings)
      .where(eq(schema.portfolioHoldings.ownerEmail, ownerEmail))
      .limit(200);

    const summary = analyzePortfolioIntelligence(holdings);
    return {
      holdings,
      summary,
    };
  },
});
