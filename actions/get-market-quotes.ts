import { defineAction } from "@agent-native/core/action";
import { z } from "zod";
import { fetchYahooQuotes } from "../server/lib/yahoo-chart.js";

export default defineAction({
  description:
    "Fetch live-ish price quotes for a comma-separated list of symbols (NSE stocks, indices, crypto, forex, commodities) from free Yahoo Finance data. Used by the watchlist.",
  schema: z.object({
    symbols: z
      .string()
      .min(1)
      .max(800)
      .describe("Comma-separated symbols, e.g. RELIANCE,TCS,^NSEI,BTC-USD"),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ symbols }) => {
    const list = symbols
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30);
    const rows = list.length > 0 ? await fetchYahooQuotes(list) : [];
    return {
      quotes: rows,
      updatedAt: new Date().toISOString(),
      source: "YAHOO_FINANCE" as const,
    };
  },
});
