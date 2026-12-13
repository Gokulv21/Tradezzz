import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Get the authenticated user's isolated virtual paper trading account, open positions with latest stored market valuation, and order history.",
  schema: z.object({}),
  http: { method: "GET" },
  readOnly: true,
  run: async () => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const db = getDb();
    const [account] = await db
      .select()
      .from(schema.paperAccounts)
      .where(eq(schema.paperAccounts.ownerEmail, ownerEmail))
      .limit(1);

    if (!account) {
      return {
        account: null,
        positions: [],
        orders: [],
        unrealizedPnlInr: 0,
        totalEquityInr: 0,
      };
    }

    const rawPositions = await db
      .select()
      .from(schema.paperPositions)
      .where(eq(schema.paperPositions.ownerEmail, ownerEmail))
      .limit(50);

    const activePositions = rawPositions.filter((p) => p.qty > 0);
    let unrealizedPnlInr = 0;
    let holdingsValueInr = 0;

    const positions = [];
    for (const pos of activePositions) {
      const [latestCandle] = await db
        .select()
        .from(schema.historicalCandles)
        .where(
          and(
            eq(schema.historicalCandles.instrumentId, pos.instrumentId),
            eq(schema.historicalCandles.timeframe, "1d"),
          ),
        )
        .orderBy(desc(schema.historicalCandles.timestampUtc))
        .limit(1);

      const markPrice = latestCandle?.close ?? pos.avgEntryPrice;
      const uPnl = Number(((markPrice - pos.avgEntryPrice) * pos.qty).toFixed(2));
      unrealizedPnlInr += uPnl;
      holdingsValueInr += markPrice * pos.qty;
      positions.push({
        ...pos,
        markPrice,
        unrealizedPnlInr: uPnl,
        dataStatus: latestCandle?.dataStatus ?? "UNAVAILABLE",
      });
    }

    const orders = await db
      .select()
      .from(schema.paperOrders)
      .where(eq(schema.paperOrders.ownerEmail, ownerEmail))
      .orderBy(desc(schema.paperOrders.createdAt))
      .limit(40);

    return {
      account,
      positions,
      orders,
      unrealizedPnlInr: Number(unrealizedPnlInr.toFixed(2)),
      totalEquityInr: Number(
        (account.cashBalanceInr + holdingsValueInr).toFixed(2),
      ),
    };
  },
});
