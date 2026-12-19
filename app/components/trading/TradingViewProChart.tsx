import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  LineSeries,
  LineStyle,
  type SeriesType,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  IconActivity,
  IconArrowBackUp,
  IconArrowForwardUp,
  IconBell,
  IconBrush,
  IconCamera,
  IconChartArea,
  IconChartBar,
  IconChartCandle,
  IconChartLine,
  IconCrosshair,
  IconEye,
  IconEyeOff,
  IconLayersIntersect,
  IconLock,
  IconLockOpen,
  IconMagnet,
  IconMaximize,
  IconMinimize,
  IconMoon,
  IconMinus,
  IconPencil,
  IconPlayerSkipForward,
  IconRuler2,
  IconSun,
  IconTimeline,
  IconTrash,
  IconTrendingDown,
  IconTrendingUp,
  IconZoomIn,
  IconZoomOut,
} from "@tabler/icons-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  calcBollingerBands,
  calcEMA,
  calcMACD,
  calcRSI,
  calcSMA,
  calcVWAP,
  type OhlcPoint,
  toHeikinAshi,
} from "@/lib/chart-indicators";

export interface ProChartCandle {
  id: string;
  timestampUtc: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  dataStatus: string;
  source: string;
}

export interface SignalOverlay {
  decision: string;
  entryMin: number;
  entryMax: number;
  stopLoss: number;
  target1: number;
  target2: number;
}

type ChartMode = "PRO" | "TRADINGVIEW_WIDGET";
type ChartType = "CANDLE" | "HEIKIN_ASHI" | "BAR" | "LINE" | "AREA";
type DrawingTool =
  | "CURSOR"
  | "TRENDLINE"
  | "HORIZONTAL"
  | "RAY"
  | "FIB"
  | "BRUSH"
  | "RULER"
  | "LONG_POS"
  | "SHORT_POS"
  | "TEXT";

interface ChartAnchor {
  time: number;
  price: number;
}

interface DrawingItem {
  id: string;
  tool: Exclude<DrawingTool, "CURSOR">;
  p1: ChartAnchor;
  p2?: ChartAnchor;
  points?: ChartAnchor[];
  text?: string;
}

interface TradingViewProChartProps {
  symbol: string;
  exchange: string;
  timeframe: "1m" | "5m" | "15m" | "1d";
  onTimeframeChange: (tf: "1m" | "5m" | "15m" | "1d") => void;
  candles: ProChartCandle[];
  signal?: SignalOverlay | null;
}

function OfficialTradingViewWidget({
  symbol,
  exchange,
  dark,
}: {
  symbol: string;
  exchange: string;
  dark: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tvSymbol = useMemo(() => {
    const clean = symbol.trim().toUpperCase();
    if (clean === "NIFTY 50") return "NSE:NIFTY";
    if (clean === "SENSEX") return "BSE:SENSEX";
    const ex = exchange.toUpperCase() === "BSE" ? "BSE" : "NSE";
    return `${ex}:${clean.replace(/\s+/g, "")}`;
  }, [symbol, exchange]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = "";
    const widgetDiv = document.createElement("div");
    widgetDiv.className = "tradingview-widget-container__widget";
    widgetDiv.style.height = "100%";
    widgetDiv.style.width = "100%";
    el.appendChild(widgetDiv);

    const script = document.createElement("script");
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: tvSymbol,
      interval: "D",
      timezone: "Asia/Kolkata",
      theme: dark ? "dark" : "light",
      style: "1",
      locale: "en",
      withdateranges: true,
      hide_side_toolbar: false,
      allow_symbol_change: true,
      details: true,
      hotlist: true,
      calendar: false,
      studies: ["STD;EMA", "STD;RSI"],
      support_host: "https://www.tradingview.com",
    });
    el.appendChild(script);
    return () => {
      el.innerHTML = "";
    };
  }, [tvSymbol, dark]);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="tradingview-widget-container h-[600px] w-full overflow-hidden rounded-lg border border-border"
      />
      <p className="text-[11px] text-muted-foreground">
        Official TradingView.com Advanced Chart ({tvSymbol}). If your region or
        symbol restricts live embed data, switch back to{" "}
        <strong>Tradezzz Pro Chart</strong> above.
      </p>
    </div>
  );
}

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

export default function TradingViewProChart({
  symbol,
  exchange,
  timeframe,
  onTimeframeChange,
  candles,
  signal,
}: TradingViewProChartProps) {
  const [mode, setMode] = useState<ChartMode>("PRO");
  const [chartType, setChartType] = useState<ChartType>("CANDLE");
  const [dark, setDark] = useState(true);
  const [logScale, setLogScale] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  // Indicators
  const [showVolume, setShowVolume] = useState(true);
  const [showEma9, setShowEma9] = useState(false);
  const [showEma20, setShowEma20] = useState(true);
  const [showEma50, setShowEma50] = useState(false);
  const [showSma200, setShowSma200] = useState(false);
  const [showBB, setShowBB] = useState(false);
  const [showVwap, setShowVwap] = useState(false);
  const [showRsi, setShowRsi] = useState(false);
  const [showMacd, setShowMacd] = useState(false);
  const [showSignalLines, setShowSignalLines] = useState(true);

  // Drawing state
  const [tool, setTool] = useState<DrawingTool>("CURSOR");
  const [drawings, setDrawings] = useState<DrawingItem[]>([]);
  const [redoStack, setRedoStack] = useState<DrawingItem[]>([]);
  const [draftAnchor, setDraftAnchor] = useState<ChartAnchor | null>(null);
  const [brushPoints, setBrushPoints] = useState<ChartAnchor[]>([]);
  const [isBrushing, setIsBrushing] = useState(false);
  const [hoverPoint, setHoverPoint] = useState<ChartAnchor | null>(null);
  const [magnetOn, setMagnetOn] = useState(false);
  const [lockDrawings, setLockDrawings] = useState(false);
  const [hideDrawings, setHideDrawings] = useState(false);
  const [replayCount, setReplayCount] = useState<number | null>(null);
  const [alertPrice, setAlertPrice] = useState<number | null>(null);
  const [, setViewportTick] = useState(0);

  // Crosshair OHLC readout
  const [hoveredBar, setHoveredBar] = useState<OhlcPoint | null>(null);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const mainContainerRef = useRef<HTMLDivElement>(null);
  const rsiContainerRef = useRef<HTMLDivElement>(null);
  const macdContainerRef = useRef<HTMLDivElement>(null);

  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);

  const ohlcData = useMemo<OhlcPoint[]>(() => {
    const seen = new Set<number>();
    const list: OhlcPoint[] = [];
    const sorted = [...candles].sort((a, b) =>
      a.timestampUtc.localeCompare(b.timestampUtc),
    );
    for (const c of sorted) {
      const sec = Math.floor(new Date(c.timestampUtc).getTime() / 1000);
      if (!Number.isFinite(sec) || seen.has(sec)) continue;
      seen.add(sec);
      list.push({
        time: sec as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      });
    }
    return list;
  }, [candles]);

  const fullBars = useMemo(
    () => (chartType === "HEIKIN_ASHI" ? toHeikinAshi(ohlcData) : ohlcData),
    [ohlcData, chartType],
  );

  const activeBars = useMemo(
    () =>
      replayCount !== null
        ? fullBars.slice(0, Math.max(10, replayCount))
        : fullBars,
    [fullBars, replayCount],
  );

  // Persist drawings per symbol
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`tradezzz.drawings.${symbol}`);
      if (saved) setDrawings(JSON.parse(saved) as DrawingItem[]);
      else setDrawings([]);
    } catch {
      setDrawings([]);
    }
  }, [symbol]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `tradezzz.drawings.${symbol}`,
        JSON.stringify(drawings),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [symbol, drawings]);

  // Main chart initialization & updates
  useEffect(() => {
    if (mode !== "PRO") return;
    const container = mainContainerRef.current;
    if (!container || activeBars.length === 0) return;

    const bg = dark ? "#131722" : "#ffffff";
    const text = dark ? "#d1d4dc" : "#1e293b";
    const grid = dark ? "rgba(42, 46, 57, 0.7)" : "rgba(226, 232, 240, 0.9)";
    const border = dark ? "#2a2e39" : "#cbd5e1";

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
      },
      grid: {
        vertLines: { color: grid },
        horzLines: { color: grid },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: border,
        mode: logScale ? 1 : 0,
      },
      timeScale: {
        borderColor: border,
        timeVisible: timeframe !== "1d",
        secondsVisible: false,
      },
    });
    chartRef.current = chart;

    let mainSeries: ISeriesApi<SeriesType>;
    if (chartType === "BAR") {
      mainSeries = chart.addSeries(BarSeries, {
        upColor: "#22c55e",
        downColor: "#ef4444",
      });
      mainSeries.setData(activeBars);
    } else if (chartType === "LINE") {
      mainSeries = chart.addSeries(LineSeries, {
        color: "#6366f1",
        lineWidth: 2,
      });
      mainSeries.setData(
        activeBars.map((b) => ({ time: b.time, value: b.close })),
      );
    } else if (chartType === "AREA") {
      mainSeries = chart.addSeries(AreaSeries, {
        lineColor: "#6366f1",
        topColor: "rgba(99, 102, 241, 0.35)",
        bottomColor: "rgba(99, 102, 241, 0.02)",
      });
      mainSeries.setData(
        activeBars.map((b) => ({ time: b.time, value: b.close })),
      );
    } else {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: "#22c55e",
        downColor: "#ef4444",
        borderVisible: false,
        wickUpColor: "#22c55e",
        wickDownColor: "#ef4444",
      });
      mainSeries.setData(activeBars);
    }
    mainSeriesRef.current = mainSeries;

    if (showVolume) {
      const vol = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "",
      });
      vol.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      vol.setData(
        activeBars.map((b) => ({
          time: b.time,
          value: b.volume,
          color:
            b.close >= b.open
              ? "rgba(34, 197, 94, 0.35)"
              : "rgba(239, 68, 68, 0.35)",
        })),
      );
    }

    if (showEma9) {
      const s = chart.addSeries(LineSeries, {
        color: "#f59e0b",
        lineWidth: 1,
        priceLineVisible: false,
      });
      s.setData(calcEMA(ohlcData, 9));
    }
    if (showEma20) {
      const s = chart.addSeries(LineSeries, {
        color: "#3b82f6",
        lineWidth: 2,
        priceLineVisible: false,
      });
      s.setData(calcEMA(ohlcData, 20));
    }
    if (showEma50) {
      const s = chart.addSeries(LineSeries, {
        color: "#a855f7",
        lineWidth: 2,
        priceLineVisible: false,
      });
      s.setData(calcEMA(ohlcData, 50));
    }
    if (showSma200) {
      const s = chart.addSeries(LineSeries, {
        color: "#ec4899",
        lineWidth: 2,
        priceLineVisible: false,
      });
      s.setData(calcSMA(ohlcData, 200));
    }
    if (showBB) {
      const bb = calcBollingerBands(ohlcData, 20, 2);
      const u = chart.addSeries(LineSeries, {
        color: "rgba(56, 189, 248, 0.7)",
        lineWidth: 1,
        priceLineVisible: false,
      });
      const l = chart.addSeries(LineSeries, {
        color: "rgba(56, 189, 248, 0.7)",
        lineWidth: 1,
        priceLineVisible: false,
      });
      u.setData(bb.upper);
      l.setData(bb.lower);
    }
    if (showVwap) {
      const s = chart.addSeries(LineSeries, {
        color: "#14b8a6",
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
      });
      s.setData(calcVWAP(ohlcData));
    }

    if (showSignalLines && signal && signal.decision !== "NO_TRADE") {
      if (signal.entryMin > 0) {
        mainSeries.createPriceLine({
          price: signal.entryMin,
          color: "#6366f1",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "Entry",
        });
      }
      if (signal.stopLoss > 0) {
        mainSeries.createPriceLine({
          price: signal.stopLoss,
          color: "#ef4444",
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: "Stop Loss",
        });
      }
      if (signal.target1 > 0) {
        mainSeries.createPriceLine({
          price: signal.target1,
          color: "#22c55e",
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: "Target 1",
        });
      }
      if (signal.target2 > 0) {
        mainSeries.createPriceLine({
          price: signal.target2,
          color: "#10b981",
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: "Target 2",
        });
      }
    }

    if (alertPrice !== null) {
      mainSeries.createPriceLine({
        price: alertPrice,
        color: "#f59e0b",
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Alert",
      });
    }

    chart.timeScale().fitContent();

    const barMap = new Map(activeBars.map((b) => [b.time, b]));
    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoveredBar(null);
        return;
      }
      const found = barMap.get(param.time as UTCTimestamp) ?? null;
      setHoveredBar(found);
    });

    const onVisibleChange = () => setViewportTick((t) => t + 1);
    chart.timeScale().subscribeVisibleTimeRangeChange(onVisibleChange);

    return () => {
      chart.timeScale().unsubscribeVisibleTimeRangeChange(onVisibleChange);
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
    };
  }, [
    mode,
    activeBars,
    ohlcData,
    chartType,
    dark,
    logScale,
    timeframe,
    showVolume,
    showEma9,
    showEma20,
    showEma50,
    showSma200,
    showBB,
    showVwap,
    showSignalLines,
    signal,
    alertPrice,
  ]);

  // RSI Sub-pane
  useEffect(() => {
    if (mode !== "PRO" || !showRsi) return;
    const container = rsiContainerRef.current;
    if (!container || ohlcData.length === 0) return;
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: dark ? "#131722" : "#fff" },
        textColor: dark ? "#d1d4dc" : "#1e293b",
      },
      grid: {
        vertLines: { color: dark ? "rgba(42,46,57,0.5)" : "#e2e8f0" },
        horzLines: { color: dark ? "rgba(42,46,57,0.5)" : "#e2e8f0" },
      },
      timeScale: { visible: false },
    });
    const rsi = chart.addSeries(LineSeries, {
      color: "#a855f7",
      lineWidth: 2,
    });
    rsi.setData(calcRSI(ohlcData, 14));
    rsi.createPriceLine({
      price: 70,
      color: "rgba(239,68,68,0.6)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "OB",
    });
    rsi.createPriceLine({
      price: 30,
      color: "rgba(34,197,94,0.6)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "OS",
    });

    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [mode, showRsi, ohlcData, dark]);

  // MACD Sub-pane
  useEffect(() => {
    if (mode !== "PRO" || !showMacd) return;
    const container = macdContainerRef.current;
    if (!container || ohlcData.length === 0) return;
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: dark ? "#131722" : "#fff" },
        textColor: dark ? "#d1d4dc" : "#1e293b",
      },
      grid: {
        vertLines: { color: dark ? "rgba(42,46,57,0.5)" : "#e2e8f0" },
        horzLines: { color: dark ? "rgba(42,46,57,0.5)" : "#e2e8f0" },
      },
      timeScale: { visible: false },
    });
    const { macd, signal: sig, histogram } = calcMACD(ohlcData);
    const hist = chart.addSeries(HistogramSeries, {});
    hist.setData(histogram);
    const mLine = chart.addSeries(LineSeries, {
      color: "#3b82f6",
      lineWidth: 1,
      priceLineVisible: false,
    });
    mLine.setData(macd);
    const sLine = chart.addSeries(LineSeries, {
      color: "#f97316",
      lineWidth: 1,
      priceLineVisible: false,
    });
    sLine.setData(sig);

    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [mode, showMacd, ohlcData, dark]);

  const toAnchor = useCallback(
    (clientX: number, clientY: number): ChartAnchor | null => {
      const container = mainContainerRef.current;
      const chart = chartRef.current;
      const series = mainSeriesRef.current;
      if (!container || !chart || !series) return null;
      const rect = container.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const rawPrice = series.coordinateToPrice(y);
      const time = chart.timeScale().coordinateToTime(x);
      if (rawPrice === null || time === null) return null;
      let price = Number(rawPrice);
      if (magnetOn) {
        const bar = activeBars.find((b) => b.time === Number(time));
        if (bar) {
          const candidates = [bar.open, bar.high, bar.low, bar.close];
          price = candidates.reduce((best, cur) =>
            Math.abs(cur - price) < Math.abs(best - price) ? cur : best,
          );
        }
      }
      return { time: Number(time), price };
    },
    [magnetOn, activeBars],
  );

  const toXY = useCallback(
    (anchor: ChartAnchor): { x: number; y: number } | null => {
      const chart = chartRef.current;
      const series = mainSeriesRef.current;
      if (!chart || !series) return null;
      const x = chart.timeScale().timeToCoordinate(anchor.time as UTCTimestamp);
      const y = series.priceToCoordinate(anchor.price);
      if (x === null || y === null) return null;
      return { x, y };
    },
    [],
  );

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool === "CURSOR" || tool === "BRUSH" || lockDrawings) return;
    const anchor = toAnchor(e.clientX, e.clientY);
    if (!anchor) return;

    if (tool === "HORIZONTAL") {
      setDrawings((prev) => [
        ...prev,
        { id: crypto.randomUUID(), tool: "HORIZONTAL", p1: anchor },
      ]);
      setRedoStack([]);
      return;
    }

    if (tool === "TEXT") {
      const label = window.prompt("Chart annotation text:", "Support / Entry");
      if (label?.trim()) {
        setDrawings((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            tool: "TEXT",
            p1: anchor,
            text: label.trim(),
          },
        ]);
        setRedoStack([]);
      }
      return;
    }

    if (!draftAnchor) {
      setDraftAnchor(anchor);
    } else {
      setDrawings((prev) => [
        ...prev,
        { id: crypto.randomUUID(), tool, p1: draftAnchor, p2: anchor },
      ]);
      setRedoStack([]);
      setDraftAnchor(null);
      setHoverPoint(null);
    }
  };

  const handleScreenshot = () => {
    const canvas = mainContainerRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${symbol}-${timeframe}-chart.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const toggleFullscreen = () => {
    const el = wrapperRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen();
      setFullscreen(true);
    } else {
      void document.exitFullscreen();
      setFullscreen(false);
    }
  };

  const displayBar = hoveredBar ?? activeBars[activeBars.length - 1] ?? null;

  const drawingTools: Array<{
    id: DrawingTool;
    label: string;
    icon: typeof IconCrosshair;
  }> = [
    { id: "CURSOR", label: "Crosshair", icon: IconCrosshair },
    { id: "TRENDLINE", label: "Trend Line", icon: IconTrendingUp },
    { id: "HORIZONTAL", label: "Horizontal Line", icon: IconMinus },
    { id: "RAY", label: "Ray", icon: IconTimeline },
    { id: "FIB", label: "Fib Retracement", icon: IconLayersIntersect },
    { id: "BRUSH", label: "Brush (Freehand)", icon: IconBrush },
    { id: "TEXT", label: "Text Note", icon: IconPencil },
    { id: "RULER", label: "Price Ruler", icon: IconRuler2 },
    { id: "LONG_POS", label: "Long Position", icon: IconActivity },
    { id: "SHORT_POS", label: "Short Position", icon: IconTrendingDown },
  ];

  const allDrawings: DrawingItem[] =
    draftAnchor && hoverPoint && tool !== "CURSOR" && tool !== "HORIZONTAL" && tool !== "TEXT"
      ? [...drawings, { id: "draft", tool, p1: draftAnchor, p2: hoverPoint }]
      : drawings;

  return (
    <div
      ref={wrapperRef}
      className={`space-y-2 rounded-xl border border-border p-3 ${
        dark ? "bg-[#0f131d] text-slate-100" : "bg-card text-foreground"
      }`}
    >
      {/* Top TradingView-style Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-border/70 p-0.5">
            <button
              type="button"
              onClick={() => setMode("PRO")}
              className={`rounded-md px-2.5 py-1 font-semibold ${
                mode === "PRO" ? "bg-primary text-primary-foreground" : ""
              }`}
            >
              Tradezzz Pro Chart
            </button>
            <button
              type="button"
              onClick={() => setMode("TRADINGVIEW_WIDGET")}
              className={`rounded-md px-2.5 py-1 font-semibold ${
                mode === "TRADINGVIEW_WIDGET"
                  ? "bg-primary text-primary-foreground"
                  : ""
              }`}
            >
              TradingView.com Live
            </button>
          </div>

          {mode === "PRO" && (
            <>
              <div className="inline-flex rounded-lg border border-border/70 p-0.5">
                {(["1m", "5m", "15m", "1d"] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => onTimeframeChange(tf)}
                    className={`rounded-md px-2 py-1 font-medium uppercase ${
                      timeframe === tf
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-muted/30"
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-lg border border-border/70 p-0.5">
                {(
                  [
                    { id: "CANDLE", label: "Candles", icon: IconChartCandle },
                    { id: "HEIKIN_ASHI", label: "Heikin Ashi", icon: IconChartCandle },
                    { id: "BAR", label: "Bars", icon: IconChartBar },
                    { id: "LINE", label: "Line", icon: IconChartLine },
                    { id: "AREA", label: "Area", icon: IconChartArea },
                  ] as const
                ).map((ct) => (
                  <button
                    key={ct.id}
                    type="button"
                    title={ct.label}
                    onClick={() => setChartType(ct.id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                      chartType === ct.id
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-muted/30"
                    }`}
                  >
                    <ct.icon size={13} />
                    <span className="hidden sm:inline">{ct.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {mode === "PRO" && (
            <>
              <button
                type="button"
                title="Set Price Alert"
                onClick={() => {
                  const base = displayBar?.close ?? 0;
                  const val = window.prompt(
                    `Set price alert for ${symbol} (INR):`,
                    base ? String(base) : "",
                  );
                  if (val === null) return;
                  const num = Number(val);
                  setAlertPrice(Number.isFinite(num) && num > 0 ? num : null);
                }}
                className={`inline-flex items-center gap-1 rounded-md border border-border/70 px-2 py-1 ${
                  alertPrice !== null ? "bg-amber-500/20 text-amber-400" : ""
                }`}
              >
                <IconBell size={13} /> Alert
              </button>
              <button
                type="button"
                title="Bar Replay (step candle by candle)"
                onClick={() => {
                  if (replayCount === null) {
                    setReplayCount(Math.max(15, Math.floor(fullBars.length * 0.6)));
                  } else if (replayCount < fullBars.length) {
                    setReplayCount((c) => (c ?? fullBars.length) + 1);
                  } else {
                    setReplayCount(null);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-md border border-border/70 px-2 py-1 ${
                  replayCount !== null ? "bg-primary text-primary-foreground" : ""
                }`}
              >
                <IconPlayerSkipForward size={13} />
                {replayCount !== null
                  ? `Replay (${replayCount}/${fullBars.length})`
                  : "Replay"}
              </button>
              {replayCount !== null && (
                <button
                  type="button"
                  onClick={() => setReplayCount(null)}
                  className="rounded-md border border-border/70 px-2 py-1 text-destructive"
                >
                  Exit Replay
                </button>
              )}
              <button
                type="button"
                onClick={() => setLogScale((v) => !v)}
                className={`rounded-md border border-border/70 px-2 py-1 ${
                  logScale ? "bg-primary text-primary-foreground" : ""
                }`}
              >
                Log
              </button>
              <button
                type="button"
                onClick={() => chartRef.current?.timeScale().fitContent()}
                className="rounded-md border border-border/70 px-2 py-1 hover:bg-muted/30"
              >
                Fit
              </button>
              <button
                type="button"
                onClick={handleScreenshot}
                title="Download PNG snapshot"
                className="rounded-md border border-border/70 p-1.5 hover:bg-muted/30"
              >
                <IconCamera size={14} />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            title="Toggle chart theme"
            className="rounded-md border border-border/70 p-1.5 hover:bg-muted/30"
          >
            {dark ? <IconSun size={14} /> : <IconMoon size={14} />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle fullscreen"
            className="rounded-md border border-border/70 p-1.5 hover:bg-muted/30"
          >
            {fullscreen ? <IconMinimize size={14} /> : <IconMaximize size={14} />}
          </button>
        </div>
      </div>

      {/* Indicator Pills */}
      {mode === "PRO" && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-muted-foreground">
            Indicators:
          </span>
          {(
            [
              ["Volume", showVolume, setShowVolume],
              ["EMA 9", showEma9, setShowEma9],
              ["EMA 20", showEma20, setShowEma20],
              ["EMA 50", showEma50, setShowEma50],
              ["SMA 200", showSma200, setShowSma200],
              ["Bollinger", showBB, setShowBB],
              ["VWAP", showVwap, setShowVwap],
              ["RSI (14)", showRsi, setShowRsi],
              ["MACD", showMacd, setShowMacd],
              ["Quant Levels", showSignalLines, setShowSignalLines],
            ] as const
          ).map(([label, active, setter]) => (
            <button
              key={label}
              type="button"
              onClick={() => setter(!active)}
              className={`rounded-full border px-2.5 py-0.5 font-medium transition ${
                active
                  ? "border-primary bg-primary/20 text-primary"
                  : "border-border/70 text-muted-foreground hover:border-primary/40"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {mode === "TRADINGVIEW_WIDGET" ? (
        <OfficialTradingViewWidget
          symbol={symbol}
          exchange={exchange}
          dark={dark}
        />
      ) : (
        <div className="flex gap-2">
          {/* Left Drawing Toolbar */}
          <div className="flex flex-col items-center gap-1 rounded-lg border border-border/70 p-1">
            {drawingTools.map((dt) => (
              <button
                key={dt.id}
                type="button"
                title={dt.label}
                onClick={() => {
                  setTool(dt.id);
                  setDraftAnchor(null);
                }}
                className={`rounded-md p-2 transition ${
                  tool === dt.id
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-muted/30"
                }`}
              >
                <dt.icon size={15} />
              </button>
            ))}
            <div className="my-1 h-px w-6 bg-border" />
            <button
              type="button"
              title="Magnet Mode (snap to OHLC)"
              onClick={() => setMagnetOn((v) => !v)}
              className={`rounded-md p-2 ${
                magnetOn
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted/30"
              }`}
            >
              <IconMagnet size={15} />
            </button>
            <button
              type="button"
              title={lockDrawings ? "Unlock drawings" : "Lock drawings"}
              onClick={() => setLockDrawings((v) => !v)}
              className={`rounded-md p-2 ${
                lockDrawings
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted/30"
              }`}
            >
              {lockDrawings ? <IconLock size={15} /> : <IconLockOpen size={15} />}
            </button>
            <button
              type="button"
              title={hideDrawings ? "Show drawings" : "Hide drawings"}
              onClick={() => setHideDrawings((v) => !v)}
              className={`rounded-md p-2 ${
                hideDrawings
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted/30"
              }`}
            >
              {hideDrawings ? <IconEyeOff size={15} /> : <IconEye size={15} />}
            </button>
            <button
              type="button"
              title="Zoom in"
              onClick={() => {
                const ts = chartRef.current?.timeScale();
                const range = ts?.getVisibleLogicalRange();
                if (ts && range) {
                  const span = (range.to - range.from) * 0.2;
                  ts.setVisibleLogicalRange({
                    from: range.from + span,
                    to: range.to - span,
                  });
                }
              }}
              className="rounded-md p-2 hover:bg-muted/30"
            >
              <IconZoomIn size={15} />
            </button>
            <button
              type="button"
              title="Zoom out"
              onClick={() => {
                const ts = chartRef.current?.timeScale();
                const range = ts?.getVisibleLogicalRange();
                if (ts && range) {
                  const span = (range.to - range.from) * 0.25;
                  ts.setVisibleLogicalRange({
                    from: range.from - span,
                    to: range.to + span,
                  });
                }
              }}
              className="rounded-md p-2 hover:bg-muted/30"
            >
              <IconZoomOut size={15} />
            </button>
            <button
              type="button"
              title="Undo drawing"
              onClick={() => {
                setDrawings((d) => {
                  if (d.length === 0) return d;
                  const last = d[d.length - 1]!;
                  setRedoStack((r) => [...r, last]);
                  return d.slice(0, -1);
                });
              }}
              className="rounded-md p-2 hover:bg-muted/30"
            >
              <IconArrowBackUp size={15} />
            </button>
            <button
              type="button"
              title="Redo drawing"
              onClick={() => {
                setRedoStack((r) => {
                  if (r.length === 0) return r;
                  const next = r[r.length - 1]!;
                  setDrawings((d) => [...d, next]);
                  return r.slice(0, -1);
                });
              }}
              className="rounded-md p-2 hover:bg-muted/30"
            >
              <IconArrowForwardUp size={15} />
            </button>
            <button
              type="button"
              title="Clear all drawings"
              onClick={() => {
                setDrawings([]);
                setDraftAnchor(null);
              }}
              className="rounded-md p-2 text-destructive hover:bg-destructive/10"
            >
              <IconTrash size={15} />
            </button>
          </div>

          {/* Chart Canvas + Sub-panes */}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="relative h-[460px] w-full overflow-hidden rounded-lg border border-border/70">
              {displayBar && (
                <div className="pointer-events-none absolute left-3 top-2 z-20 flex flex-wrap items-center gap-3 rounded bg-black/45 px-2.5 py-1 text-[11px] text-white backdrop-blur-xs">
                  <strong>
                    {symbol} · {timeframe.toUpperCase()}
                  </strong>
                  <span>O: ₹{displayBar.open}</span>
                  <span>H: ₹{displayBar.high}</span>
                  <span>L: ₹{displayBar.low}</span>
                  <span>C: ₹{displayBar.close}</span>
                  <span>Vol: {displayBar.volume.toLocaleString("en-IN")}</span>
                </div>
              )}

              <div ref={mainContainerRef} className="h-full w-full" />

              {/* Interactive Drawing Overlay */}
              <svg
                onClick={handleSvgClick}
                onMouseDown={(e) => {
                  if (tool !== "BRUSH" || lockDrawings) return;
                  const pt = toAnchor(e.clientX, e.clientY);
                  if (pt) {
                    setIsBrushing(true);
                    setBrushPoints([pt]);
                  }
                }}
                onMouseMove={(e) => {
                  if (tool === "BRUSH" && isBrushing) {
                    const pt = toAnchor(e.clientX, e.clientY);
                    if (pt) setBrushPoints((prev) => [...prev, pt]);
                    return;
                  }
                  if (!draftAnchor || tool === "CURSOR") return;
                  const pt = toAnchor(e.clientX, e.clientY);
                  if (pt) setHoverPoint(pt);
                }}
                onMouseUp={() => {
                  if (tool === "BRUSH" && isBrushing) {
                    setIsBrushing(false);
                    if (brushPoints.length > 1) {
                      setDrawings((prev) => [
                        ...prev,
                        {
                          id: crypto.randomUUID(),
                          tool: "BRUSH",
                          p1: brushPoints[0]!,
                          points: brushPoints,
                        },
                      ]);
                      setRedoStack([]);
                    }
                    setBrushPoints([]);
                  }
                }}
                className={`absolute inset-0 z-10 h-full w-full ${
                  tool === "CURSOR" ? "pointer-events-none" : "cursor-crosshair"
                }`}
              >
                {!hideDrawings &&
                  brushPoints.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      points={brushPoints
                        .map((pt) => toXY(pt))
                        .filter((xy): xy is { x: number; y: number } => xy !== null)
                        .map((xy) => `${xy.x},${xy.y}`)
                        .join(" ")}
                    />
                  )}
                {!hideDrawings &&
                  allDrawings.map((d) => {
                  const c1 = toXY(d.p1);
                  if (!c1) return null;

                  if (d.tool === "HORIZONTAL") {
                    return (
                      <g key={d.id}>
                        <line
                          x1={0}
                          x2="100%"
                          y1={c1.y}
                          y2={c1.y}
                          stroke="#f59e0b"
                          strokeWidth={1.5}
                          strokeDasharray="4 4"
                        />
                        <text
                          x={8}
                          y={c1.y - 4}
                          fill="#f59e0b"
                          fontSize={10}
                          fontWeight={600}
                        >
                          ₹{d.p1.price.toFixed(2)}
                        </text>
                      </g>
                    );
                  }

                  if (d.tool === "TEXT") {
                    return (
                      <text
                        key={d.id}
                        x={c1.x}
                        y={c1.y}
                        fill="#38bdf8"
                        fontSize={12}
                        fontWeight={600}
                      >
                        {d.text}
                      </text>
                    );
                  }

                  if (!d.p2) return null;
                  const c2 = toXY(d.p2);
                  if (!c2) return null;

                  if (d.tool === "TRENDLINE" || d.tool === "RAY") {
                    const dx = c2.x - c1.x;
                    const dy = c2.y - c1.y;
                    const x2 = d.tool === "RAY" ? c1.x + dx * 10 : c2.x;
                    const y2 = d.tool === "RAY" ? c1.y + dy * 10 : c2.y;
                    return (
                      <line
                        key={d.id}
                        x1={c1.x}
                        y1={c1.y}
                        x2={x2}
                        y2={y2}
                        stroke="#38bdf8"
                        strokeWidth={2}
                      />
                    );
                  }

                  if (d.tool === "RULER") {
                    const diff = d.p2.price - d.p1.price;
                    const pct = ((diff / d.p1.price) * 100).toFixed(2);
                    const x = Math.min(c1.x, c2.x);
                    const y = Math.min(c1.y, c2.y);
                    const w = Math.abs(c2.x - c1.x);
                    const h = Math.abs(c2.y - c1.y);
                    return (
                      <g key={d.id}>
                        <rect
                          x={x}
                          y={y}
                          width={w}
                          height={h}
                          fill={
                            diff >= 0
                              ? "rgba(34,197,94,0.16)"
                              : "rgba(239,68,68,0.16)"
                          }
                          stroke={diff >= 0 ? "#22c55e" : "#ef4444"}
                        />
                        <text
                          x={x + 6}
                          y={y + 16}
                          fill="#ffffff"
                          fontSize={11}
                          fontWeight={700}
                        >
                          {diff >= 0 ? "+" : ""}₹{diff.toFixed(2)} ({pct}%)
                        </text>
                      </g>
                    );
                  }

                  if (d.tool === "FIB") {
                    const left = Math.min(c1.x, c2.x);
                    const right = Math.max(c1.x, c2.x, left + 80);
                    return (
                      <g key={d.id}>
                        {FIB_LEVELS.map((lvl) => {
                          const y = c1.y + (c2.y - c1.y) * lvl;
                          const price =
                            d.p1.price + (d.p2!.price - d.p1.price) * lvl;
                          return (
                            <g key={lvl}>
                              <line
                                x1={left}
                                x2={right}
                                y1={y}
                                y2={y}
                                stroke="#a855f7"
                                strokeWidth={1}
                                strokeDasharray="3 3"
                              />
                              <text
                                x={left + 4}
                                y={y - 3}
                                fill="#e9d5ff"
                                fontSize={10}
                              >
                                {(lvl * 100).toFixed(1)}% (₹{price.toFixed(1)})
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    );
                  }

                  if (d.tool === "LONG_POS") {
                    const entryY = c1.y;
                    const targetY = Math.min(c1.y, c2.y);
                    const stopY = entryY + Math.abs(c1.y - c2.y) * 0.5;
                    const left = Math.min(c1.x, c2.x);
                    const width = Math.max(90, Math.abs(c2.x - c1.x));
                    return (
                      <g key={d.id}>
                        <rect
                          x={left}
                          y={targetY}
                          width={width}
                          height={Math.max(12, entryY - targetY)}
                          fill="rgba(34,197,94,0.22)"
                          stroke="#22c55e"
                        />
                        <rect
                          x={left}
                          y={entryY}
                          width={width}
                          height={Math.max(12, stopY - entryY)}
                          fill="rgba(239,68,68,0.22)"
                          stroke="#ef4444"
                        />
                      </g>
                    );
                  }

                  if (d.tool === "BRUSH" && d.points && d.points.length > 1) {
                    const pts = d.points
                      .map((pt) => toXY(pt))
                      .filter((xy): xy is { x: number; y: number } => xy !== null)
                      .map((xy) => `${xy.x},${xy.y}`)
                      .join(" ");
                    return (
                      <polyline
                        key={d.id}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={2}
                        points={pts}
                      />
                    );
                  }

                  if (d.tool === "SHORT_POS" && d.p2) {
                    const c2s = toXY(d.p2);
                    if (!c2s) return null;
                    const entryY = c1.y;
                    const targetY = Math.max(c1.y, c2s.y);
                    const stopY = entryY - Math.abs(c2s.y - c1.y) * 0.5;
                    const left = Math.min(c1.x, c2s.x);
                    const width = Math.max(90, Math.abs(c2s.x - c1.x));
                    return (
                      <g key={d.id}>
                        <rect
                          x={left}
                          y={stopY}
                          width={width}
                          height={Math.max(12, entryY - stopY)}
                          fill="rgba(239,68,68,0.22)"
                          stroke="#ef4444"
                        />
                        <rect
                          x={left}
                          y={entryY}
                          width={width}
                          height={Math.max(12, targetY - entryY)}
                          fill="rgba(34,197,94,0.22)"
                          stroke="#22c55e"
                        />
                      </g>
                    );
                  }

                  return null;
                })}
              </svg>
            </div>

            {showRsi && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-muted-foreground">
                  RSI (14)
                </div>
                <div
                  ref={rsiContainerRef}
                  className="h-[130px] w-full overflow-hidden rounded-lg border border-border/70"
                />
              </div>
            )}

            {showMacd && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-muted-foreground">
                  MACD (12, 26, 9)
                </div>
                <div
                  ref={macdContainerRef}
                  className="h-[140px] w-full overflow-hidden rounded-lg border border-border/70"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
