import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { z } from "zod";
import { handleTraderChat } from "../server/lib/ai-trader.js";

export default defineAction({
  description:
    "AI trading chat. Understands plain-English commands such as 'analyze RELIANCE', 'buy 5 TCS', 'sell all ITC', 'what should I buy today?', 'show my portfolio' and 'teach me risk management'. Uses free Yahoo Finance NSE data, the quant decision engine, and executes paper BUY/SELL orders (SELL credits cash to the paper account).",
  schema: z.object({
    message: z
      .string()
      .min(1)
      .max(1000)
      .describe(
        "User message, e.g. 'analyze RELIANCE', 'buy 5 TCS', 'sell all TCS', 'show my portfolio'",
      ),
  }),
  run: async ({ message }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    return handleTraderChat({ ownerEmail, orgId, message });
  },
});
