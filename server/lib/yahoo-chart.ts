export type ChartTimeframe =
  | "1m"
  | "5m"
  | "15m"
  | "30m"
  | "1h"
  | "1d"
  | "1w";

export interface ChartCandleBar {
  /** Unix timestamp in seconds (start of the bar). */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ChartData {
  ticker: string;
  name: string;
  currency: string;
  exchange: string;
  timezone: string;
  is24x7: boolean;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  dataStatus: "DELAYED";
  source: "YAHOO_FINANCE";
  timeframe: ChartTimeframe;
  gmtoffset: number;
  updatedAt: string;
  candles: ChartCandleBar[];
}

export interface QuoteRow {
  symbol: string;
  ticker: string;
  name: string;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  currency: string;
  exchange: string;
  is24x7: boolean;
  error?: string;
}

export interface SymbolSearchResult {
  key: string;
  ticker: string;
  name: string;
  exchange: string;
  type: string;
}

const TIMEFRAME_MAP: Record<
  ChartTimeframe,
  { interval: string; range: string; intraday: boolean }
> = {
  "1m": { interval: "1m", range: "1d", intraday: true },
  "5m": { interval: "5m", range: "5d", intraday: true },
  "15m": { interval: "15m", range: "1mo", intraday: true },
  "30m": { interval: "30m", range: "1mo", intraday: true },
  "1h": { interval: "60m", range: "3mo", intraday: true },
  "1d": { interval: "1d", range: "2y", intraday: false },
  "1w": { interval: "1wk", range: "5y", intraday: false },
};

const SYMBOL_ALIASES: Record<string, string> = {
  NIFTY: "^NSEI",
  NIFTY50: "^NSEI",
  "NIFTY 50": "^NSEI",
  BANKNIFTY: "^NSEBANK",
  "BANK NIFTY": "^NSEBANK",
  NIFTYBANK: "^NSEBANK",
  SENSEX: "^BSESN",
  BTC: "BTC-USD",
  BITCOIN: "BTC-USD",
  ETH: "ETH-USD",
  ETHEREUM: "ETH-USD",
  SOL: "SOL-USD",
  SOLANA: "SOL-USD",
  XRP: "XRP-USD",
  DOGE: "DOGE-USD",
  DOGECOIN: "DOGE-USD",
  BNB: "BNB-USD",
  ADA: "ADA-USD",
  GOLD: "GC=F",
  SILVER: "SI=F",
  CRUDE: "CL=F",
  CRUDEOIL: "CL=F",
  "CRUDE OIL": "CL=F",
  OIL: "CL=F",
  NATGAS: "NG=F",
  USDINR: "USDINR=X",
  EURUSD: "EURUSD=X",
  GBPUSD: "GBPUSD=X",
  USDJPY: "USDJPY=X",
};

function withSuffix(symbol: string, suffix: string): string {
  const clean = symbol.trim().toUpperCase().replace(/\s+/g, "");
  if (!clean) return clean;
  if (clean.includes(".") || clean.startsWith("^")) return clean;
  return `${clean}${suffix}`;
}

/**
 * Turns a user or watchlist symbol into a Yahoo Finance ticker.
 * Examples: "RELIANCE" -> "RELIANCE.NS", "NIFTY 50" -> "^NSEI",
 * "BTC-USD" -> "BTC-USD", "BSE:TCS" -> "TCS.BO", "US:AAPL" -> "AAPL".
 */
export function resolveChartTicker(input: string): string {
  const raw = input.trim().toUpperCase();
  if (!raw) return raw;

  const prefixed = raw.match(
    /^(NSE|BSE|CRYPTO|US|NASDAQ|NYSE|INDEX|FX|COMMODITY|GLOBAL):(.+)$/,
  );
  if (prefixed) {
    const prefix = prefixed[1]!;
    const rest = prefixed[2]!.trim();
    if (prefix === "NSE") return withSuffix(rest, ".NS");
    if (prefix === "BSE") return withSuffix(rest, ".BO");
    const alias = SYMBOL_ALIASES[rest] ?? SYMBOL_ALIASES[rest.replace(/\s+/g, "")];
    if (alias) return alias;
    return rest.replace(/\s+/g, "");
  }

  const alias = SYMBOL_ALIASES[raw] ?? SYMBOL_ALIASES[raw.replace(/\s+/g, "")];
  if (alias) return alias;

  if (
    raw.includes(".") ||
    raw.includes("^") ||
    raw.includes("=") ||
    /-(USD|EUR|GBP|JPY|INR|USDT)$/.test(raw)
  ) {
    return raw.replace(/\s+/g, "");
  }

  return withSuffix(raw, ".NS");
}

export function isAlwaysOnTicker(ticker: string): boolean {
  return /-USD$/.test(ticker) || /=X$/.test(ticker) || /=F$/.test(ticker);
}

function cleanNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

interface YahooChartMeta {
  currency?: string;
  symbol?: string;
  exchangeName?: string;
  exchangeTimezoneName?: string;
  gmtoffset?: number;
  regularMarketPrice?: number;
  shortName?: string;
  longName?: string;
}

interface YahooChartResponse {
  chart?: {
    error?: { description?: string };
    result?: Array<{
      meta?: YahooChartMeta;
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
}

const YAHOO_HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; Tradezzz/1.0)",
  Accept: "application/json",
};

async function yahooJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: YAHOO_HEADERS,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Yahoo Finance returned HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

function parseYahooResult(
  json: YahooChartResponse,
  ticker: string,
): {
  meta: YahooChartMeta;
  candles: ChartCandleBar[];
} {
  if (json.chart?.error) {
    throw new Error(
      json.chart.error.description ?? `Yahoo Finance error for ${ticker}`,
    );
  }
  const result = json.chart?.result?.[0];
  const meta = result?.meta ?? {};
  const timestamps = result?.timestamp ?? [];
  const quote = result?.indicators?.quote?.[0];
  if (!result || !quote || timestamps.length === 0) {
    return { meta, candles: [] };
  }

  const candles: ChartCandleBar[] = [];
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
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close) ||
      open <= 0 ||
      high <= 0 ||
      low <= 0 ||
      close <= 0
    ) {
      continue;
    }
    const digits = close >= 500 ? 2 : close >= 10 ? 2 : 4;
    candles.push({
      time: Math.floor(ts),
      open: Number(open.toFixed(digits)),
      high: Number(Math.max(high, open, close).toFixed(digits)),
      low: Number(Math.min(low, open, close).toFixed(digits)),
      close: Number(close.toFixed(digits)),
      volume: Number.isFinite(volume) && volume > 0 ? Math.round(volume) : 0,
    });
  }
  return { meta, candles };
}

function computePreviousClose(
  candles: ChartCandleBar[],
  intraday: boolean,
  gmtoffsetSeconds: number,
): number {
  if (candles.length === 0) return 0;
  if (candles.length === 1) return candles[0]!.close;
  if (!intraday) return candles[candles.length - 2]!.close;

  const last = candles[candles.length - 1]!;
  const offset =
    Number.isFinite(gmtoffsetSeconds) && gmtoffsetSeconds !== 0
      ? gmtoffsetSeconds
      : 0;
  const lastDay = Math.floor((last.time + offset) / 86400);
  for (let i = candles.length - 2; i >= 0; i--) {
    const bar = candles[i]!;
    if (Math.floor((bar.time + offset) / 86400) !== lastDay) {
      return bar.close;
    }
  }
  return candles[candles.length - 2]!.close;
}

const chartCache = new Map<string, { expires: number; data: ChartData }>();
const CHART_TTL_MS = 6_000;

export async function fetchYahooChart(params: {
  symbol: string;
  timeframe: ChartTimeframe;
}): Promise<ChartData> {
  const ticker = resolveChartTicker(params.symbol);
  if (!ticker) {
    throw new Error("Symbol is empty");
  }
  const timeframe = params.timeframe;
  const cacheKey = `${ticker}|${timeframe}`;
  const cached = chartCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const { interval, range, intraday } = TIMEFRAME_MAP[timeframe];
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    ticker,
  )}?range=${range}&interval=${interval}&includePrePost=false&events=div%2Csplit`;

  const json = await yahooJson<YahooChartResponse>(url);
  const parsed = parseYahooResult(json, ticker);
  const meta = parsed.meta;
  const candles =
    parsed.candles.length > 1500
      ? parsed.candles.slice(-1500)
      : parsed.candles;
  if (candles.length === 0) {
    throw new Error(`No price data found for ${params.symbol}`);
  }

  const gmtoffset = cleanNumber(meta.gmtoffset) ?? 0;
  const last = candles[candles.length - 1]!;
  const price = cleanNumber(meta.regularMarketPrice) ?? last.close;
  const previousClose = computePreviousClose(candles, intraday, gmtoffset);
  const change = Number((price - previousClose).toFixed(4));
  const changePct =
    previousClose > 0
      ? Number(((change / previousClose) * 100).toFixed(2))
      : 0;

  const data: ChartData = {
    ticker,
    name: meta.shortName ?? meta.longName ?? params.symbol.toUpperCase(),
    currency: meta.currency ?? "INR",
    exchange: meta.exchangeName ?? "",
    timezone: meta.exchangeTimezoneName ?? "Asia/Kolkata",
    is24x7: isAlwaysOnTicker(ticker),
    price,
    previousClose,
    change,
    changePct,
    dataStatus: "DELAYED",
    source: "YAHOO_FINANCE",
    timeframe,
    gmtoffset,
    updatedAt: new Date().toISOString(),
    candles,
  };

  chartCache.set(cacheKey, {
    expires: Date.now() + CHART_TTL_MS,
    data,
  });
  if (chartCache.size > 200) {
    const now = Date.now();
    for (const [key, entry] of chartCache) {
      if (entry.expires <= now) chartCache.delete(key);
    }
  }
  return data;
}

const quoteCache = new Map<string, { expires: number; row: QuoteRow }>();
const QUOTE_TTL_MS = 10_000;

async function fetchSingleQuote(requestSymbol: string): Promise<QuoteRow> {
  const ticker = resolveChartTicker(requestSymbol);
  const cached = quoteCache.get(ticker);
  if (cached && cached.expires > Date.now()) {
    return { ...cached.row, symbol: requestSymbol };
  }

  const base: QuoteRow = {
    symbol: requestSymbol,
    ticker,
    name: requestSymbol,
    price: 0,
    previousClose: 0,
    change: 0,
    changePct: 0,
    currency: "INR",
    exchange: "",
    is24x7: isAlwaysOnTicker(ticker),
  };

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      ticker,
    )}?range=5d&interval=1d&includePrePost=false`;
    const json = await yahooJson<YahooChartResponse>(url);
    const { meta, candles } = parseYahooResult(json, ticker);
    if (candles.length === 0) {
      return { ...base, error: "No data" };
    }
    const last = candles[candles.length - 1]!;
    const price = cleanNumber(meta.regularMarketPrice) ?? last.close;
    const previousClose = computePreviousClose(
      candles,
      false,
      cleanNumber(meta.gmtoffset) ?? 0,
    );
    const change = Number((price - previousClose).toFixed(4));
    const changePct =
      previousClose > 0
        ? Number(((change / previousClose) * 100).toFixed(2))
        : 0;
    const row: QuoteRow = {
      ...base,
      name: meta.shortName ?? meta.longName ?? requestSymbol,
      price,
      previousClose,
      change,
      changePct,
      currency: meta.currency ?? "INR",
      exchange: meta.exchangeName ?? "",
    };
    quoteCache.set(ticker, { expires: Date.now() + QUOTE_TTL_MS, row });
    return row;
  } catch (err) {
    return {
      ...base,
      error: err instanceof Error ? err.message : "Quote failed",
    };
  }
}

export async function fetchYahooQuotes(
  symbols: string[],
): Promise<QuoteRow[]> {
  const unique: string[] = [];
  for (const s of symbols) {
    const clean = s.trim();
    if (clean && !unique.includes(clean)) unique.push(clean);
  }
  const rows: QuoteRow[] = [];
  for (let i = 0; i < unique.length; i += 8) {
    const batch = unique.slice(i, i + 8);
    const results = await Promise.all(batch.map((s) => fetchSingleQuote(s)));
    rows.push(...results);
  }
  return rows;
}

const EXCHANGE_LABELS: Record<string, string> = {
  NSI: "NSE",
  NSE: "NSE",
  BSE: "BSE",
  NMS: "NASDAQ",
  NCM: "NASDAQ",
  NGM: "NASDAQ",
  NYQ: "NYSE",
  NYE: "NYSE",
  PCX: "NYSE",
  ASE: "NYSE",
  CCC: "Crypto",
  CCY: "Forex",
  CMX: "Commodity",
  CME: "Commodity",
  NYM: "Commodity",
  OQB: "OTC",
  OTC: "OTC",
};

/**
 * Free Yahoo symbol search across Indian stocks, world stocks, crypto, forex
 * and commodities. Used by the Charts symbol picker and the watchlist.
 */
export async function searchYahooSymbols(
  query: string,
): Promise<SymbolSearchResult[]> {
  const q = query.trim();
  if (q.length < 1) return [];
  const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
    q,
  )}&quotesCount=10&newsCount=0&listsCount=0`;
  const json = await yahooJson<{
    quotes?: Array<{
      symbol?: string;
      shortname?: string;
      longname?: string;
      exchange?: string;
      quoteType?: string;
    }>;
  }>(url);

  const results: SymbolSearchResult[] = [];
  const seen = new Set<string>();
  for (const item of json.quotes ?? []) {
    const ticker = (item.symbol ?? "").trim().toUpperCase();
    if (!ticker) continue;
    const quoteType = item.quoteType ?? "EQUITY";

    let key: string;
    if (ticker.endsWith(".NS")) {
      key = ticker.slice(0, -3);
    } else if (ticker.endsWith(".BO")) {
      key = `BSE:${ticker.slice(0, -3)}`;
    } else if (ticker.startsWith("^")) {
      key = ticker;
    } else {
      key = `US:${ticker}`;
    }
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      key,
      ticker,
      name: item.shortname ?? item.longname ?? ticker,
      exchange: EXCHANGE_LABELS[item.exchange ?? ""] ?? item.exchange ?? "",
      type: quoteType,
    });
    if (results.length >= 8) break;
  }
  return results;
}
