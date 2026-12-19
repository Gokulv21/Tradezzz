export interface YahooCandleBar {
  timestampUtc: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

const INDEX_TICKER_MAP: Record<string, string> = {
  "NIFTY 50": "^NSEI",
  "NIFTY NEXT 50": "^NSMIDCP",
  SENSEX: "^BSESN",
};

/**
 * Converts an Indian instrument symbol + exchange into a Yahoo Finance ticker.
 */
export function toYahooSymbol(symbol: string, exchange: string): string {
  const upper = symbol.trim().toUpperCase();
  if (INDEX_TICKER_MAP[upper]) {
    return INDEX_TICKER_MAP[upper];
  }
  const suffix = exchange.toUpperCase() === "BSE" ? ".BO" : ".NS";
  return `${upper.replace(/\s+/g, "")}${suffix}`;
}

function intervalToRange(timeframe: "1d" | "15m" | "5m" | "1m"): {
  interval: string;
  range: string;
} {
  switch (timeframe) {
    case "1m":
      return { interval: "1m", range: "5d" };
    case "5m":
      return { interval: "5m", range: "1mo" };
    case "15m":
      return { interval: "15m", range: "1mo" };
    case "1d":
    default:
      return { interval: "1d", range: "1y" };
  }
}

/**
 * Fetches free OHLCV market candles from Yahoo Finance for NSE/BSE symbols.
 * Works globally without an Indian broker API key or Indian IP.
 */
export async function fetchYahooCandles(params: {
  symbol: string;
  exchange: string;
  timeframe: "1d" | "15m" | "5m" | "1m";
}): Promise<{ ticker: string; candles: YahooCandleBar[] }> {
  const ticker = toYahooSymbol(params.symbol, params.exchange);
  const { interval, range } = intervalToRange(params.timeframe);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=${range}&interval=${interval}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; Tradezzz/1.0)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error(`Yahoo Finance returned HTTP ${res.status} for ${ticker}`);
  }

  const json = (await res.json()) as {
    chart?: {
      error?: { description?: string };
      result?: Array<{
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: Array<number | null>;
            high?: Array<number | null>;
            low?: Array<number | null>;
            close?: Array<number | null>;
            volume?: Array<number | null>;
          }>;
        };
      }>;
    };
  };

  if (json.chart?.error) {
    throw new Error(
      json.chart.error.description ?? `Yahoo Finance error for ${ticker}`,
    );
  }

  const result = json.chart?.result?.[0];
  const timestamps = result?.timestamp ?? [];
  const quote = result?.indicators?.quote?.[0];
  if (!result || !quote || timestamps.length === 0) {
    return { ticker, candles: [] };
  }

  const candles: YahooCandleBar[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const open = quote.open?.[i];
    const high = quote.high?.[i];
    const low = quote.low?.[i];
    const close = quote.close?.[i];
    const volume = quote.volume?.[i] ?? 0;

    if (
      typeof ts !== "number" ||
      typeof open !== "number" ||
      typeof high !== "number" ||
      typeof low !== "number" ||
      typeof close !== "number" ||
      open <= 0 ||
      high <= 0 ||
      low <= 0 ||
      close <= 0
    ) {
      continue;
    }

    const validHigh = Math.max(high, open, close);
    const validLow = Math.min(low, open, close);
    candles.push({
      timestampUtc: new Date(ts * 1000).toISOString(),
      open: Number(open.toFixed(2)),
      high: Number(validHigh.toFixed(2)),
      low: Number(validLow.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume: Math.max(0, Math.round(volume ?? 0)),
    });
  }

  return { ticker, candles };
}
