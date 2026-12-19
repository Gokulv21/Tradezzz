import type { Time, UTCTimestamp } from "lightweight-charts";

export interface Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type ChartType = "candles" | "line" | "area";
export type ChartTimeframe = "1m" | "5m" | "15m" | "30m" | "1h" | "1d" | "1w";

export const TIMEFRAMES: Array<{ id: ChartTimeframe; label: string }> = [
  { id: "1m", label: "1m" },
  { id: "5m", label: "5m" },
  { id: "15m", label: "15m" },
  { id: "30m", label: "30m" },
  { id: "1h", label: "1H" },
  { id: "1d", label: "1D" },
  { id: "1w", label: "1W" },
];

export function isIntraday(timeframe: ChartTimeframe): boolean {
  return timeframe !== "1d" && timeframe !== "1w";
}

/** Converts a unix-seconds bar time into lightweight-charts time. */
export function toChartTime(ts: number, intraday: boolean): Time {
  if (intraday) return ts as UTCTimestamp;
  const d = new Date(ts * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function niceLabel(symbol: string): string {
  const s = symbol.trim();
  const map: Record<string, string> = {
    "^NSEI": "NIFTY 50",
    "^NSEBANK": "BANK NIFTY",
    "^BSESN": "SENSEX",
    "BTC-USD": "BTC/USD",
    "ETH-USD": "ETH/USD",
    "SOL-USD": "SOL/USD",
    "XRP-USD": "XRP/USD",
    "DOGE-USD": "DOGE/USD",
    "GC=F": "GOLD",
    "SI=F": "SILVER",
    "CL=F": "CRUDE OIL",
    "NG=F": "NAT GAS",
    "USDINR=X": "USD/INR",
    "EURUSD=X": "EUR/USD",
    "GBPUSD=X": "GBP/USD",
    "USDJPY=X": "USD/JPY",
  };
  if (map[s.toUpperCase()]) return map[s.toUpperCase()]!;
  if (/^US:/i.test(s)) return s.slice(3).toUpperCase();
  if (/^BSE:/i.test(s)) return s.slice(4).toUpperCase();
  return s.replace(/\.(NS|BO)$/i, "").toUpperCase();
}

export function baseIndianSymbol(symbol: string): string {
  return symbol.replace(/^(NSE|BSE):/i, "").replace(/\.(NS|BO)$/i, "").toUpperCase();
}

export function currencySymbol(currency: string): string {
  const c = currency.toUpperCase();
  if (c === "INR") return "₹";
  if (c === "USD") return "$";
  if (c === "EUR") return "€";
  if (c === "GBP") return "£";
  if (c === "JPY") return "¥";
  return `${c} `;
}

export function formatPrice(value: number, currency = "INR"): string {
  if (!Number.isFinite(value)) return "—";
  const digits = value >= 1000 ? 2 : value >= 1 ? 2 : 4;
  const body = value.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${currencySymbol(currency)}${body}`;
}

export function formatVolume(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "—";
  if (value >= 1e7) return `${(value / 1e7).toFixed(2)} Cr`;
  if (value >= 1e5) return `${(value / 1e5).toFixed(2)} L`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)} K`;
  return String(Math.round(value));
}

/** Formats a lightweight-charts time value in the exchange's timezone. */
export function formatAxisTime(
  time: Time,
  timezone: string,
  intraday: boolean,
): string {
  let date: Date;
  if (typeof time === "number") {
    date = new Date((time as number) * 1000);
  } else if (typeof time === "string") {
    const [y, m, d] = time.split("-").map(Number);
    date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  } else {
    date = new Date(Date.UTC(time.year, time.month - 1, time.day));
  }
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: intraday ? timezone || "Asia/Kolkata" : "UTC",
      day: "2-digit",
      month: "short",
      ...(intraday
        ? { hour: "2-digit", minute: "2-digit", hour12: false }
        : { year: "2-digit" }),
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace("T", " ");
  }
}

export function sma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]!;
    if (i >= period) sum -= values[i - period]!;
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function ema(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i]! * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function rsi(bars: Bar[], period = 14): Array<number | null> {
  const out: Array<number | null> = new Array(bars.length).fill(null);
  if (bars.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const delta = bars[i]!.close - bars[i - 1]!.close;
    if (delta >= 0) gain += delta;
    else loss -= delta;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < bars.length; i++) {
    const delta = bars[i]!.close - bars[i - 1]!.close;
    const g = delta > 0 ? delta : 0;
    const l = delta < 0 ? -delta : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function bollinger(
  values: number[],
  period = 20,
  mult = 2,
): {
  upper: Array<number | null>;
  middle: Array<number | null>;
  lower: Array<number | null>;
} {
  const middle = sma(values, period);
  const upper: Array<number | null> = new Array(values.length).fill(null);
  const lower: Array<number | null> = new Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i++) {
    const mean = middle[i];
    if (mean == null) continue;
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      variance += (values[j]! - mean) ** 2;
    }
    const sd = Math.sqrt(variance / period);
    upper[i] = mean + mult * sd;
    lower[i] = mean - mult * sd;
  }
  return { upper, middle, lower };
}

export function macd(
  values: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): {
  macdLine: Array<number | null>;
  signal: Array<number | null>;
  histogram: Array<number | null>;
} {
  const fastEma = ema(values, fast);
  const slowEma = ema(values, slow);
  const macdLine: Array<number | null> = values.map((_, i) => {
    if (i < slow - 1) return null;
    const f = fastEma[i];
    const s = slowEma[i];
    return f != null && s != null ? f - s : null;
  });
  const firstIdx = macdLine.findIndex((v) => v != null);
  const signal: Array<number | null> = new Array(values.length).fill(null);
  const histogram: Array<number | null> = new Array(values.length).fill(null);
  if (firstIdx < 0) return { macdLine, signal, histogram };
  const compact = macdLine
    .slice(firstIdx)
    .map((v) => (v == null ? 0 : v));
  const sig = ema(compact, signalPeriod);
  for (let i = 0; i < compact.length; i++) {
    const s = sig[i];
    if (s == null) continue;
    const idx = firstIdx + i;
    signal[idx] = s;
    const m = macdLine[idx];
    if (m != null) histogram[idx] = m - s;
  }
  return { macdLine, signal, histogram };
}

/** Intraday session VWAP (resets each exchange-local calendar day). */
export function vwap(bars: Bar[], gmtoffsetSeconds = 0): Array<number | null> {
  const out: Array<number | null> = new Array(bars.length).fill(null);
  const offset = gmtoffsetSeconds || 0;
  let day = -1;
  let cumulativePv = 0;
  let cumulativeVol = 0;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]!;
    const barDay = Math.floor((b.time + offset) / 86400);
    if (barDay !== day) {
      day = barDay;
      cumulativePv = 0;
      cumulativeVol = 0;
    }
    if (b.volume <= 0) continue;
    const typical = (b.high + b.low + b.close) / 3;
    cumulativePv += typical * b.volume;
    cumulativeVol += b.volume;
    if (cumulativeVol > 0) out[i] = cumulativePv / cumulativeVol;
  }
  return out;
}
