import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { z } from "zod";
import { executePaperOrder } from "../server/lib/paper-order-service.js";

export default defineAction({
  description:
    "Place a simulated BUY or SELL paper order against the latest stored candle price, enforcing Risk Engine limits and NSE statutory charges.",
  schema: z.object({
    instrumentId: z.string().min(1).describe("Instrument ID from registry"),
    side: z.enum(["BUY", "SELL"]).describe("Order side"),
    qty: z.number().int().min(1).max(100000).describe("Share quantity"),
    stopLoss: z.number().min(0).default(0).describe("Optional stop-loss price"),
    target1: z.number().min(0).default(0).describe("Optional target-1 price"),
  }),
  run: async ({ instrumentId, side, qty, stopLoss, target1 }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    return executePaperOrder({
      ownerEmail,
      orgId,
      instrumentId,
      side,
      qty,
      stopLoss,
      target1,
    });
  },
});
