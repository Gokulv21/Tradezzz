import { defineAction, fail } from "@agent-native/core/action";
import { z } from "zod";
import { fetchYahooChart } from "../server/lib/yahoo-chart.js";

export default defineAction({
  description:
    "Fetch a TradingView-style OHLCV chart from free Yahoo Finance data for any NSE/BSE stock, index, US stock, crypto, forex or commodity symbol. Supports timeframes 1m, 5m, 15m, 30m, 1h, 1d, 1w. Crypto/forex/commodity symbols update 24/7.",
  schema: z.object({
    symbol: z
      .string()
      .min(1)
      .max(40)
      .describe(
        "Symbol, e.g. RELIANCE, TCS, 'NIFTY 50', 'BANK NIFTY', BTC-USD, GOLD, USDINR, or US:AAPL",
      ),
    timeframe: z
      .enum(["1m", "5m", "15m", "30m", "1h", "1d", "1w"])
      .default("15m")
      .describe("Candle timeframe"),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ symbol, timeframe }) => {
    try {
      return await fetchYahooChart({ symbol, timeframe });
    } catch (err) {
      fail(
        err instanceof Error ? err.message : "Could not fetch chart data",
        { errorCode: "UPSTREAM_ERROR", statusCode: 502 },
      );
    }
  },
});
