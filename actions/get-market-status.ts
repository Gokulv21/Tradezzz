import { defineAction } from "@agent-native/core/action";
import { z } from "zod";
import { getIndianMarketStatus } from "../server/lib/market-session.js";

export default defineAction({
  description:
    "Get the deterministic Indian market (NSE/BSE) session status in Asia/Kolkata timezone along with data feed availability.",
  schema: z.object({}),
  http: { method: "GET" },
  readOnly: true,
  run: async () => {
    return getIndianMarketStatus(new Date(), "UNAVAILABLE");
  },
});
