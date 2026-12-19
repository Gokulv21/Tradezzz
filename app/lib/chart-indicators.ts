import type { UTCTimestamp } from "lightweight-charts";

export interface OhlcPoint {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LinePoint {
  time: UTCTimestamp;
  value: number;
}

/**
 * Converts standard OHLC candles into Heikin-Ashi candles.
 */
export function toHeikinAshi(candles: OhlcPoint[]): OhlcPoint[] {
  const out: OhlcPoint[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const prev = out[i - 1];
    const haOpen = prev ? (prev.open + prev.close) / 2 : (c.open + c.close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    out.push({
      time: c.time,
      open: Number(haOpen.toFixed(2)),
      high: Number(haHigh.toFixed(2)),
      low: Number(haLow.toFixed(2)),
      close: Number(haClose.toFixed(2)),
      volume: c.volume,
    });
  }
  return out;
}

export function calcSMA(candles: OhlcPoint[], period: number): LinePoint[] {
  const out: LinePoint[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i]!.close;
    if (i >= period) sum -= candles[i - period]!.close;
    if (i >= period - 1) {
      out.push({
        time: candles[i]!.time,
        value: Number((sum / period).toFixed(2)),
      });
    }
  }
  return out;
}

export function calcEMA(candles: OhlcPoint[], period: number): LinePoint[] {
  const out: LinePoint[] = [];
  if (candles.length < period) return out;
  const k = 2 / (period + 1);
  let ema =
    candles.slice(0, period).reduce((acc, c) => acc + c.close, 0) / period;
  out.push({ time: candles[period - 1]!.time, value: Number(ema.toFixed(2)) });
  for (let i = period; i < candles.length; i++) {
    ema = candles[i]!.close * k + ema * (1 - k);
    out.push({ time: candles[i]!.time, value: Number(ema.toFixed(2)) });
  }
  return out;
}

export function calcBollingerBands(
  candles: OhlcPoint[],
  period = 20,
  mult = 2,
): { upper: LinePoint[]; middle: LinePoint[]; lower: LinePoint[] } {
  const upper: LinePoint[] = [];
  const middle: LinePoint[] = [];
  const lower: LinePoint[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const mean = slice.reduce((a, b) => a + b.close, 0) / period;
    const variance =
      slice.reduce((a, b) => a + (b.close - mean) ** 2, 0) / period;
    const std = Math.sqrt(variance);
    const time = candles[i]!.time;
    middle.push({ time, value: Number(mean.toFixed(2)) });
    upper.push({ time, value: Number((mean + mult * std).toFixed(2)) });
    lower.push({ time, value: Number((mean - mult * std).toFixed(2)) });
  }
  return { upper, middle, lower };
}

export function calcVWAP(candles: OhlcPoint[]): LinePoint[] {
  const out: LinePoint[] = [];
  let cumPv = 0;
  let cumVol = 0;
  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    const vol = Math.max(1, c.volume);
    cumPv += typical * vol;
    cumVol += vol;
    out.push({
      time: c.time,
      value: Number((cumPv / cumVol).toFixed(2)),
    });
  }
  return out;
}

export function calcRSI(candles: OhlcPoint[], period = 14): LinePoint[] {
  const out: LinePoint[] = [];
  if (candles.length <= period) return out;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = candles[i]!.close - candles[i - 1]!.close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  const rs0 = avgLoss === 0 ? 100 : avgGain / avgLoss;
  out.push({
    time: candles[period]!.time,
    value: Number((100 - 100 / (1 + rs0)).toFixed(2)),
  });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i]!.close - candles[i - 1]!.close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    out.push({ time: candles[i]!.time, value: Number(rsi.toFixed(2)) });
  }
  return out;
}

export function calcMACD(
  candles: OhlcPoint[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): {
  macd: LinePoint[];
  signal: LinePoint[];
  histogram: Array<{ time: UTCTimestamp; value: number; color: string }>;
} {
  const emaFast = calcEMA(candles, fast);
  const emaSlow = calcEMA(candles, slow);
  const fastMap = new Map(emaFast.map((p) => [p.time, p.value]));
  const macd: LinePoint[] = [];
  for (const s of emaSlow) {
    const f = fastMap.get(s.time);
    if (f !== undefined) {
      macd.push({ time: s.time, value: Number((f - s.value).toFixed(2)) });
    }
  }
  const signal: LinePoint[] = [];
  const histogram: Array<{ time: UTCTimestamp; value: number; color: string }> =
    [];
  if (macd.length < signalPeriod) return { macd, signal, histogram };

  const k = 2 / (signalPeriod + 1);
  let sig =
    macd.slice(0, signalPeriod).reduce((a, b) => a + b.value, 0) / signalPeriod;
  for (let i = signalPeriod - 1; i < macd.length; i++) {
    const m = macd[i]!;
    if (i > signalPeriod - 1) sig = m.value * k + sig * (1 - k);
    const sigVal = Number(sig.toFixed(2));
    const histVal = Number((m.value - sigVal).toFixed(2));
    signal.push({ time: m.time, value: sigVal });
    histogram.push({
      time: m.time,
      value: histVal,
      color: histVal >= 0 ? "rgba(34,197,94,0.65)" : "rgba(239,68,68,0.65)",
    });
  }
  return { macd, signal, histogram };
}
