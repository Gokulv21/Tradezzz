import type { IndicatorSnapshot, OhlcvCandle } from "./types.js";

export function computeSma(values: number[], period: number): number {
  if (values.length < period || period <= 0) return NaN;
  const slice = values.slice(values.length - period);
  return slice.reduce((acc, v) => acc + v, 0) / period;
}

export function computeEmaSeries(values: number[], period: number): number[] {
  if (values.length === 0 || period <= 0) return [];
  const k = 2 / (period + 1);
  const result: number[] = [values[0]!];
  for (let i = 1; i < values.length; i++) {
    const prev = result[i - 1]!;
    result.push(values[i]! * k + prev * (1 - k));
  }
  return result;
}

export function computeRsi(closes: number[], period = 14): number {
  if (closes.length <= period) return NaN;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i]! - closes[i - 1]!;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i]! - closes[i - 1]!;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

export function computeAtr(candles: OhlcvCandle[], period = 14): number {
  if (candles.length <= period) return NaN;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const cur = candles[i]!;
    const prev = candles[i - 1]!;
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close),
    );
    trs.push(tr);
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]!) / period;
  }
  return atr;
}

export function computeAdx(candles: OhlcvCandle[], period = 14): number {
  if (candles.length <= period * 2) return NaN;
  const dxList: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const cur = candles[i]!;
    const prev = candles[i - 1]!;
    const upMove = cur.high - prev.high;
    const downMove = prev.low - cur.low;
    const plusDm = upMove > downMove && upMove > 0 ? upMove : 0;
    const minusDm = downMove > upMove && downMove > 0 ? downMove : 0;
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close),
    );
    if (tr > 0) {
      const plusDi = (plusDm / tr) * 100;
      const minusDi = (minusDm / tr) * 100;
      const sum = plusDi + minusDi;
      dxList.push(sum === 0 ? 0 : (Math.abs(plusDi - minusDi) / sum) * 100);
    }
  }
  if (dxList.length < period) return NaN;
  return computeSma(dxList, period);
}

export function computeIndicatorSnapshot(
  candles: OhlcvCandle[],
): IndicatorSnapshot | null {
  if (candles.length < 50) return null;
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);
  const close = closes[closes.length - 1]!;
  const ema20Series = computeEmaSeries(closes, 20);
  const ema50Series = computeEmaSeries(closes, 50);
  const ema20 = ema20Series[ema20Series.length - 1]!;
  const ema50 = ema50Series[ema50Series.length - 1]!;
  const sma20 = computeSma(closes, 20);
  const rsi14 = computeRsi(closes, 14);
  const atr14 = computeAtr(candles, 14);
  const adx14 = computeAdx(candles, 14);

  const prev10 = closes[closes.length - 11]!;
  const roc10 = prev10 > 0 ? ((close - prev10) / prev10) * 100 : 0;

  const recent20 = closes.slice(closes.length - 20);
  const variance =
    recent20.reduce((sum, v) => sum + (v - sma20) ** 2, 0) / 20;
  const stdDev = Math.sqrt(variance);
  const bollingerUpper = sma20 + 2 * stdDev;
  const bollingerLower = sma20 - 2 * stdDev;

  const prior20Candles = candles.slice(candles.length - 21, candles.length - 1);
  const donchianHigh20 = Math.max(...prior20Candles.map((c) => c.high));
  const donchianLow20 = Math.min(...prior20Candles.map((c) => c.low));

  const avgVol20 = computeSma(volumes.slice(0, volumes.length - 1), 20);
  const currentVol = volumes[volumes.length - 1]!;
  const relativeVolume = avgVol20 > 0 ? currentVol / avgVol20 : 1;

  if (
    [ema20, ema50, sma20, rsi14, atr14, adx14].some((v) => !Number.isFinite(v))
  ) {
    return null;
  }

  return {
    close,
    ema20,
    ema50,
    sma20,
    rsi14,
    roc10,
    atr14,
    adx14,
    bollingerUpper,
    bollingerLower,
    donchianHigh20,
    donchianLow20,
    relativeVolume,
  };
}
