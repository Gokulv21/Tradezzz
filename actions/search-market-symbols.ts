import { defineAction } from "@agent-native/core/action";
import { z } from "zod";
import { searchYahooSymbols } from "../server/lib/yahoo-chart.js";

export default defineAction({
  description:
    "Search stocks, indices, crypto, forex and commodities by name or symbol using free Yahoo Finance search. Returns add-ready watchlist keys.",
  schema: z.object({
    query: z.string().min(1).max(60).describe("Search text, e.g. reliance, bitcoin, nifty, apple"),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ query }) => {
    try {
      const results = await searchYahooSymbols(query);
      return { results };
    } catch {
      return { results: [] };
    }
  },
});
