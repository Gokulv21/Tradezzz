import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { useSearchParams } from "react-router";
import { useActionQuery } from "@agent-native/core/client/hooks";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type Logical,
  type Time,
} from "lightweight-charts";
import {
  IconChartCandle,
  IconChartLine,
  IconClock,
  IconMinus,
  IconPointer,
  IconSearch,
  IconShieldCheck,
  IconTrash,
  IconTrendingUp,
  IconX,
} from "@tabler/icons-react";
import {
  bollinger,
  ema,
  formatAxisTime,
  formatPrice,
  formatVolume,
  isIntraday,
  macd,
  niceLabel,
  rsi,
  sma,
  TIMEFRAMES,
  toChartTime,
  vwap,
  type Bar,
  type ChartTimeframe,
  type ChartType,
} from "./chart-math";
import TradingViewProChart, {
  type ProChartCandle,
} from "./TradingViewProChart";

interface ChartResponse {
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
  dataStatus: string;
  source: string;
  timeframe: ChartTimeframe;
  gmtoffset: number;
  updatedAt: string;
  candles: Bar[];
}

interface QuoteRow {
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

interface SearchItem {
  key: string;
  ticker: string;
  name: string;
  exchange: string;
  type: string;
}

type IndicatorId = "sma20" | "ema50" | "bb" | "rsi" | "macd" | "vwap";

const INDICATORS: Array<{ id: IndicatorId; label: string; intradayOnly?: boolean }> = [
  { id: "sma20", label: "SMA 20" },
  { id: "ema50", label: "EMA 50" },
  { id: "bb", label: "Bollinger" },
  { id: "rsi", label: "RSI 14" },
  { id: "macd", label: "MACD" },
  { id: "vwap", label: "VWAP", intradayOnly: true },
];

const CHART_TYPES: Array<{ id: ChartType; label: string }> = [
  { id: "candles", label: "Candles" },
  { id: "line", label: "Line" },
  { id: "area", label: "Area" },
];

type WatchTab = "India" | "Indices" | "24/7";
const WATCH_TABS: WatchTab[] = ["India", "Indices", "24/7"];
const WATCH_KEY = "tradezzz.watchlist.v1";

interface WatchItem {
  s: string;
  n?: string;
}

const DEFAULT_WATCHLISTS: Record<WatchTab, WatchItem[]> = {
  India: [
    "RELIANCE",
    "TCS",
    "HDFCBANK",
    "INFY",
    "ICICIBANK",
    "ITC",
    "SBIN",
    "BHARTIARTL",
    "LT",
    "AXISBANK",
  ].map((s) => ({ s })),
  Indices: ["^NSEI", "^NSEBANK", "^BSESN"].map((s) => ({ s })),
  "24/7": [
    "BTC-USD",
    "ETH-USD",
    "SOL-USD",
    "XRP-USD",
    "GC=F",
    "SI=F",
    "CL=F",
    "USDINR=X",
    "EURUSD=X",
  ].map((s) => ({ s })),
};

function loadWatchlists(): Record<WatchTab, WatchItem[]> {
  if (typeof window === "undefined") return DEFAULT_WATCHLISTS;
  try {
    const saved = window.localStorage.getItem(WATCH_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<Record<WatchTab, WatchItem[]>>;
      const merged: Record<WatchTab, WatchItem[]> = {
        India: DEFAULT_WATCHLISTS.India,
        Indices: DEFAULT_WATCHLISTS.Indices,
        "24/7": DEFAULT_WATCHLISTS["24/7"],
      };
      for (const tab of WATCH_TABS) {
        if (Array.isArray(parsed[tab])) merged[tab] = parsed[tab]!;
      }
      return merged;
    }
  } catch {
    // ignore bad local storage
  }
  return DEFAULT_WATCHLISTS;
}

type Drawing =
  | {
      id: string;
      type: "trendline";
      a: { logical: number; price: number };
      b: { logical: number; price: number };
    }
  | { id: string; type: "hline"; price: number };

type DrawTool = "cursor" | "trendline" | "hline";

function SymbolSearch({
  placeholder,
  onPick,
}: {
  placeholder: string;
  onPick: (item: SearchItem) => void;
}) {
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);

  const { data, isFetching } = useActionQuery(
    "search-market-symbols",
    { query: debounced.length >= 2 ? debounced : "nifty" },
    { enabled: open && debounced.length >= 2 },
  );
  const results = (data?.results ?? []) as SearchItem[];

  return (
    <div className="tv-search">
      <IconSearch size={15} />
      <input
        type="text"
        value={text}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 180)}
      />
      {text && (
        <button
          type="button"
          className="tv-search-clear"
          aria-label="Clear search"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setText("")}
        >
          <IconX size={13} />
        </button>
      )}
      {open && debounced.length >= 2 && (
        <div className="tv-search-menu">
          {isFetching && results.length === 0 ? (
            <div className="tv-search-empty">Searching...</div>
          ) : results.length === 0 ? (
            <div className="tv-search-empty">
              No match. Try a symbol like RELIANCE or BTC-USD.
            </div>
          ) : (
            results.map((r) => (
              <button
                key={r.key}
                type="button"
                className="tv-search-row"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(r);
                  setText("");
                  setOpen(false);
                }}
              >
                <span className="tv-search-main">
                  <strong>{niceLabel(r.key)}</strong>
                  <small>{r.name}</small>
                </span>
                <span className="tv-search-ex">
                  {r.exchange}
                  {r.type ? ` · ${r.type}` : ""}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function WatchlistPanel({
  activeSymbol,
  autoRefresh,
  onSelect,
}: {
  activeSymbol: string;
  autoRefresh: boolean;
  onSelect: (symbol: string) => void;
}) {
  const [tab, setTab] = useState<WatchTab>("India");
  const [lists, setLists] = useState<Record<WatchTab, WatchItem[]>>(loadWatchlists);

  useEffect(() => {
    try {
      window.localStorage.setItem(WATCH_KEY, JSON.stringify(lists));
    } catch {
      // storage may be blocked
    }
  }, [lists]);

  const items = lists[tab];
  const symbolsParam = items.map((i) => i.s).join(",");

  const { data: quotesData } = useActionQuery(
    "get-market-quotes",
    { symbols: symbolsParam || "RELIANCE" },
    {
      enabled: items.length > 0,
      refetchInterval: autoRefresh ? 15_000 : false,
    },
  );
  const quoteMap = useMemo(() => {
    const map = new Map<string, QuoteRow>();
    for (const q of (quotesData?.quotes ?? []) as QuoteRow[]) {
      map.set(q.symbol, q);
    }
    return map;
  }, [quotesData]);

  const addItem = (item: WatchItem) => {
    setLists((prev) => {
      const list = prev[tab];
      if (list.some((x) => x.s === item.s)) return prev;
      return { ...prev, [tab]: [...list, item] };
    });
    onSelect(item.s);
  };

  const removeItem = (symbol: string) => {
    setLists((prev) => ({
      ...prev,
      [tab]: prev[tab].filter((x) => x.s !== symbol),
    }));
  };

  return (
    <aside className="panel tv-watch">
      <div className="tv-watch-head">
        <div>
          <div className="eyebrow">WATCHLIST</div>
          <h2>Your market list</h2>
        </div>
      </div>

      <div className="tv-watch-tabs">
        {WATCH_TABS.map((t) => (
          <button
            key={t}
            type="button"
            className={`tv-watch-tab ${tab === t ? "active" : ""}`}
            onClick={() => setTab(t)}
          >
            {t === "24/7" ? "24/7" : t}
          </button>
        ))}
      </div>

      <SymbolSearch
        placeholder="Add stock, crypto, gold..."
        onPick={(r) => addItem({ s: r.key, n: r.name })}
      />

      <div className="tv-watch-list">
        {items.length === 0 ? (
          <p className="tv-watch-empty">
            No symbols here yet. Search above to add one.
          </p>
        ) : (
          items.map((item) => {
            const q = quoteMap.get(item.s);
            const up = (q?.changePct ?? 0) >= 0;
            const active = item.s === activeSymbol;
            return (
              <div
                key={item.s}
                className={`tv-watch-row ${active ? "active" : ""}`}
              >
                <button
                  type="button"
                  className="tv-watch-pick"
                  onClick={() => onSelect(item.s)}
                  title={q?.name ?? item.n ?? item.s}
                >
                  <span className="tv-watch-name">
                    <strong>{niceLabel(item.s)}</strong>
                    <small>{item.n ?? q?.name ?? item.s}</small>
                  </span>
                  <span className="tv-watch-quote">
                    <strong>
                      {q && q.price > 0
                        ? formatPrice(q.price, q.currency)
                        : q?.error
                          ? "—"
                          : "…"}
                    </strong>
                    <small
                      className={
                        q && q.price > 0 ? (up ? "val-pos" : "val-neg") : ""
                      }
                    >
                      {q && q.price > 0
                        ? `${up ? "+" : ""}${q.changePct.toFixed(2)}%`
                        : ""}
                    </small>
                  </span>
                </button>
                <button
                  type="button"
                  className="tv-watch-remove"
                  aria-label={`Remove ${item.s}`}
                  onClick={() => removeItem(item.s)}
                >
                  <IconX size={12} />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="tv-watch-note">
        <IconClock size={13} /> India tab: NSE stocks. 24/7 tab: crypto, gold,
        crude and forex, open round the clock.
      </div>
    </aside>
  );
}

export default function ChartsView() {
  const [params, setParams] = useSearchParams();
  const symbol = params.get("symbol") || "NIFTY 50";
  const [timeframe, setTimeframe] = useState<ChartTimeframe>("15m");
  const [chartType, setChartType] = useState<ChartType>("candles");
  const [proMode, setProMode] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [indicators, setIndicators] = useState<Record<IndicatorId, boolean>>({
    sma20: true,
    ema50: false,
    bb: false,
    rsi: false,
    macd: false,
    vwap: false,
  });
  const [tool, setTool] = useState<DrawTool>("cursor");
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [pendingDraw, setPendingDraw] = useState<{
    logical: number;
    price: number;
  } | null>(null);
  const [drawTick, setDrawTick] = useState(0);

  const intraday = isIntraday(timeframe);

  const { data: chartRes, isLoading, error } = useActionQuery(
    "get-market-chart",
    { symbol, timeframe },
    { refetchInterval: autoRefresh ? 5_000 : false, retry: 1 },
  );
  const chart = (chartRes as ChartResponse | undefined) ?? undefined;
  const bars = chart?.candles ?? [];
  const lastBar = bars.length > 0 ? bars[bars.length - 1] : undefined;

  // ----- Refs consumed by the imperative chart engine -----
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<{
    main: ISeriesApi<any> | null;
    volume: ISeriesApi<any> | null;
    lines: Record<string, ISeriesApi<any>>;
    all: Array<ISeriesApi<any>>;
    priceLines: IPriceLine[];
  }>({ main: null, volume: null, lines: {}, all: [], priceLines: [] });
  const appliedRef = useRef<{ key: string; len: number }>({ key: "", len: 0 });
  const dataRef = useRef<ChartResponse | undefined>(chart);
  dataRef.current = chart;
  const chartTypeRef = useRef<ChartType>(chartType);
  chartTypeRef.current = chartType;
  const applyDataRef = useRef<() => void>(() => {});

  const indicatorKey =
    INDICATORS.filter((i) => indicators[i.id])
      .map((i) => i.id)
      .join(",") + (intraday ? "|i" : "|d");

  // 1) Create the chart once.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const instance = createChart(host, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "#ffffff" },
        textColor: "#6b7080",
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "#f1f2f6" },
        horzLines: { color: "#f1f2f6" },
      },
      rightPriceScale: {
        borderColor: "#e6e8ef",
        scaleMargins: { top: 0.08, bottom: 0.24 },
      },
      timeScale: {
        borderColor: "#e6e8ef",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 5,
      },
      crosshair: { mode: CrosshairMode.Normal },
    });
    chartRef.current = instance;

    const onRangeChange = () => setDrawTick((t) => t + 1);
    instance.timeScale().subscribeVisibleLogicalRangeChange(onRangeChange);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => setDrawTick((t) => t + 1));
      ro.observe(host);
    }

    return () => {
      try {
        instance.timeScale().unsubscribeVisibleLogicalRangeChange(onRangeChange);
      } catch {
        // chart already gone
      }
      ro?.disconnect();
      instance.remove();
      chartRef.current = null;
    };
  }, []);

  // 2) Fill every series with the latest candles.
  const applyData = useCallback(() => {
    const instance = chartRef.current;
    const st = seriesRef.current;
    const data = dataRef.current;
    if (!instance || !st.main || !data) return;
    const dataBars = data.candles;
    if (dataBars.length === 0) return;

    const isIntradayTf = isIntraday(data.timeframe);
    const times = dataBars.map((b) => toChartTime(b.time, isIntradayTf));
    const closes = dataBars.map((b) => b.close);
    const cType = chartTypeRef.current;
    const key = `${data.ticker}|${data.timeframe}|${cType}`;
    const prev = appliedRef.current;
    const incremental =
      prev.key === key &&
      prev.len > 0 &&
      dataBars.length >= prev.len &&
      dataBars.length - prev.len <= 1;

    const volColor = (b: Bar) =>
      b.close >= b.open ? "rgba(22,163,74,.42)" : "rgba(225,29,72,.42)";

    const setLine = (
      s: ISeriesApi<any> | undefined,
      values: Array<number | null> | undefined,
    ) => {
      if (!s) return;
      const points: Array<{ time: Time; value: number }> = [];
      if (values) {
        for (let i = 0; i < values.length; i++) {
          const v = values[i];
          if (v != null && Number.isFinite(v)) {
            points.push({ time: times[i]!, value: Number(v.toFixed(4)) });
          }
        }
      }
      s.setData(points);
    };

    if (incremental) {
      const i = dataBars.length - 1;
      const bar = dataBars[i]!;
      const t = times[i]!;
      if (cType === "candles") {
        st.main.update({
          time: t,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        });
      } else {
        st.main.update({ time: t, value: bar.close });
      }
      st.volume?.update({ time: t, value: bar.volume, color: volColor(bar) });
    } else {
      if (cType === "candles") {
        st.main.setData(
          dataBars.map((b, i) => ({
            time: times[i]!,
            open: b.open,
            high: b.high,
            low: b.low,
            close: b.close,
          })),
        );
      } else {
        st.main.setData(
          dataBars.map((b, i) => ({ time: times[i]!, value: b.close })),
        );
      }
      st.volume?.setData(
        dataBars.map((b, i) => ({
          time: times[i]!,
          value: b.volume,
          color: volColor(b),
        })),
      );
    }

    // Overlays & panes always get a fresh setData (cheap, keeps values exact).
    setLine(st.lines.sma20, sma(closes, 20));
    setLine(st.lines.ema50, ema(closes, 50));
    if (st.lines.bbUpper || st.lines.bbMid || st.lines.bbLower) {
      const bb = bollinger(closes, 20, 2);
      setLine(st.lines.bbUpper, bb.upper);
      setLine(st.lines.bbMid, bb.middle);
      setLine(st.lines.bbLower, bb.lower);
    }
    if (st.lines.vwap) {
      setLine(st.lines.vwap, isIntradayTf ? vwap(dataBars, data.gmtoffset) : []);
    }
    if (st.lines.rsi) {
      setLine(st.lines.rsi, rsi(dataBars, 14));
    }
    if (st.lines.macdHist || st.lines.macdLine) {
      const m = macd(closes, 12, 26, 9);
      if (st.lines.macdHist) {
        const hist: Array<{
          time: Time;
          value: number;
          color: string;
        }> = [];
        for (let i = 0; i < m.histogram.length; i++) {
          const v = m.histogram[i];
          if (v == null || !Number.isFinite(v)) continue;
          hist.push({
            time: times[i]!,
            value: Number(v.toFixed(4)),
            color: v >= 0 ? "rgba(22,163,74,.55)" : "rgba(225,29,72,.55)",
          });
        }
        st.lines.macdHist.setData(hist);
      }
      setLine(st.lines.macdLine, m.macdLine);
      setLine(st.lines.macdSignal, m.signal);
    }

    if (!incremental) {
      const visibleCount = isIntradayTf ? 160 : 120;
      instance.timeScale().setVisibleLogicalRange({
        from: Math.max(0, dataBars.length - visibleCount),
        to: dataBars.length + 4,
      });
      appliedRef.current = { key, len: dataBars.length };
    } else {
      appliedRef.current = { key, len: dataBars.length };
    }
    setDrawTick((t) => t + 1);
  }, []);
  applyDataRef.current = applyData;

  useEffect(() => {
    applyData();
  }, [chart, applyData]);

  // 3) Rebuild series when chart type or enabled indicators change.
  const rebuildSeries = useCallback(() => {
    const instance = chartRef.current;
    if (!instance) return;
    const st = seriesRef.current;

    for (const s of st.all) {
      try {
        instance.removeSeries(s);
      } catch {
        // series already removed with its pane
      }
    }
    st.main = null;
    st.volume = null;
    st.lines = {};
    st.all = [];
    st.priceLines = [];

    let guard = 0;
    while (instance.panes().length > 1 && guard < 12) {
      guard++;
      try {
        instance.removePane(instance.panes().length - 1);
      } catch {
        break;
      }
    }

    const cType = chartTypeRef.current;
    let main: ISeriesApi<any>;
    if (cType === "candles") {
      main = instance.addSeries(CandlestickSeries, {
        upColor: "#16a34a",
        downColor: "#e11d48",
        borderVisible: false,
        wickUpColor: "#16a34a",
        wickDownColor: "#e11d48",
      });
    } else if (cType === "line") {
      main = instance.addSeries(LineSeries, {
        color: "#615a9c",
        lineWidth: 2,
        priceLineVisible: false,
      });
    } else {
      main = instance.addSeries(AreaSeries, {
        lineColor: "#615a9c",
        lineWidth: 2,
        topColor: "rgba(97,90,156,.22)",
        bottomColor: "rgba(97,90,156,.01)",
        priceLineVisible: false,
      });
    }
    st.main = main;
    st.all.push(main);

    const volume = instance.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    instance.priceScale("volume", 0).applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    st.volume = volume;
    st.all.push(volume);

    const addLine = (
      key: string,
      options: Record<string, unknown>,
      paneIndex = 0,
    ) => {
      const s = instance.addSeries(
        LineSeries,
        {
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
          ...options,
        },
        paneIndex,
      );
      st.lines[key] = s;
      st.all.push(s);
      return s;
    };

    const on = indicators;
    if (on.sma20) {
      addLine("sma20", { color: "#f59e0b", lineWidth: 1 });
    }
    if (on.ema50) {
      addLine("ema50", { color: "#7c3aed", lineWidth: 1 });
    }
    if (on.bb) {
      addLine("bbUpper", {
        color: "#0ea5e9",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
      });
      addLine("bbMid", { color: "#0ea5e9", lineWidth: 1 });
      addLine("bbLower", {
        color: "#0ea5e9",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
      });
    }
    if (on.vwap && isIntraday(dataRef.current?.timeframe ?? "15m")) {
      addLine("vwap", { color: "#0891b2", lineWidth: 1 });
    }

    let nextPane = 1;
    if (on.rsi) {
      const rsiSeries = addLine(
        "rsi",
        {
          color: "#7c3aed",
          lineWidth: 2,
          lastValueVisible: true,
          priceLineVisible: false,
        },
        nextPane,
      );
      st.priceLines.push(
        rsiSeries.createPriceLine({
          price: 70,
          color: "#c7cad6",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
          title: "",
        }),
        rsiSeries.createPriceLine({
          price: 30,
          color: "#c7cad6",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
          title: "",
        }),
      );
      const pane = instance.panes()[nextPane];
      try {
        pane?.setHeight(110);
      } catch {
        // pane not ready
      }
      nextPane++;
    }
    if (on.macd) {
      const hist = instance.addSeries(
        HistogramSeries,
        {
          priceLineVisible: false,
          lastValueVisible: false,
        },
        nextPane,
      );
      st.lines.macdHist = hist;
      st.all.push(hist);
      addLine("macdLine", { color: "#615a9c", lineWidth: 1 }, nextPane);
      addLine("macdSignal", { color: "#f59e0b", lineWidth: 1 }, nextPane);
      const pane = instance.panes()[nextPane];
      try {
        pane?.setHeight(130);
      } catch {
        // pane not ready
      }
      nextPane++;
    }

    appliedRef.current = { key: "", len: 0 };
    applyDataRef.current();
  }, [indicators]);

  useEffect(() => {
    rebuildSeries();
  }, [chartType, indicatorKey, rebuildSeries]);

  // 4) Time axis formatting follows the active timeframe + exchange timezone.
  const timezone = chart?.timezone ?? "Asia/Kolkata";
  useEffect(() => {
    const instance = chartRef.current;
    if (!instance) return;
    const tfIntraday = isIntraday(timeframe);
    instance.applyOptions({
      timeScale: { timeVisible: tfIntraday, secondsVisible: false },
      localization: {
        timeFormatter: (t: Time) => formatAxisTime(t, timezone, tfIntraday),
      },
    });
  }, [timeframe, timezone]);

  // 5) Clear drawings when the loaded instrument or timeframe changes.
  useEffect(() => {
    setDrawings([]);
    setPendingDraw(null);
  }, [symbol, timeframe]);

  const selectSymbol = useCallback(
    (next: string) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          p.set("symbol", next);
          return p;
        },
        { replace: true },
      );
      setTool("cursor");
    },
    [setParams],
  );

  const handleDrawClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const instance = chartRef.current;
    const main = seriesRef.current.main;
    const host = hostRef.current;
    if (!instance || !main || !host) return;
    const rect = host.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const paneSize = instance.paneSize(0);
    if (x < 0 || y < 0 || x > paneSize.width || y > paneSize.height) return;
    const logical = instance.timeScale().coordinateToLogical(x);
    const price = main.coordinateToPrice(y);
    if (logical == null || price == null) return;
    const point = { logical: Number(logical), price: Number(price) };

    if (tool === "hline") {
      setDrawings((prev) => [
        ...prev,
        { id: crypto.randomUUID(), type: "hline", price: point.price },
      ]);
      return;
    }
    if (tool === "trendline") {
      if (!pendingDraw) {
        setPendingDraw(point);
        return;
      }
      setDrawings((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          type: "trendline",
          a: pendingDraw,
          b: point,
        },
      ]);
      setPendingDraw(null);
    }
  };

  // Drawing coordinates are derived on every render; drawTick forces redraws
  // when the chart is scrolled, zoomed or resized.
  const drawingEls: ReactNode[] = [];
  {
    const instance = chartRef.current;
    const main = seriesRef.current.main;
    if (instance && main) {
      const xOf = (logical: number) =>
        instance.timeScale().logicalToCoordinate(logical as Logical);
      const yOf = (price: number) => main.priceToCoordinate(price);
      const plotWidth = instance.paneSize(0).width;

      for (const d of drawings) {
        if (d.type === "hline") {
          const y = yOf(d.price);
          if (y == null) continue;
          drawingEls.push(
            <g key={d.id}>
              <line
                x1={0}
                x2={plotWidth}
                y1={y}
                y2={y}
                stroke="#615a9c"
                strokeWidth={1.4}
                strokeDasharray="6 4"
              />
              <rect
                x={4}
                y={y - 15}
                width={formatPrice(d.price).length * 7 + 8}
                height={15}
                rx={3}
                fill="#615a9c"
              />
              <text x={9} y={y - 4} fontSize={10} fill="#fff">
                {formatPrice(d.price, chart?.currency)}
              </text>
            </g>,
          );
        } else {
          const x1 = xOf(d.a.logical);
          const y1 = yOf(d.a.price);
          const x2 = xOf(d.b.logical);
          const y2 = yOf(d.b.price);
          if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
          drawingEls.push(
            <g key={d.id}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#615a9c"
                strokeWidth={1.7}
              />
              <circle cx={x1} cy={y1} r={3.5} fill="#615a9c" />
              <circle cx={x2} cy={y2} r={3.5} fill="#615a9c" />
            </g>,
          );
        }
      }
      if (pendingDraw) {
        const px = xOf(pendingDraw.logical);
        const py = yOf(pendingDraw.price);
        if (px != null && py != null) {
          drawingEls.push(
            <circle
              key="pending"
              cx={px}
              cy={py}
              r={4}
              fill="none"
              stroke="#615a9c"
              strokeWidth={2}
            />,
          );
        }
      }
    }
  }

  const up = (chart?.change ?? 0) >= 0;
  const currency = chart?.currency ?? "INR";
  const priceReady = Boolean(chart && chart.price > 0);

  return (
    <div className="tv-page">
      <div className="tv-layout">
        <aside className="panel tv-rail" aria-label="Chart tools">
          <button
            type="button"
            className={`tv-rail-btn ${tool === "cursor" ? "active" : ""}`}
            title="Cursor (pan and inspect)"
            onClick={() => {
              setTool("cursor");
              setPendingDraw(null);
            }}
          >
            <IconPointer size={17} />
          </button>
          <button
            type="button"
            className={`tv-rail-btn ${tool === "trendline" ? "active" : ""}`}
            title="Trendline: click two points"
            onClick={() => {
              setTool("trendline");
              setPendingDraw(null);
            }}
          >
            <IconTrendingUp size={17} />
          </button>
          <button
            type="button"
            className={`tv-rail-btn ${tool === "hline" ? "active" : ""}`}
            title="Horizontal price line: click once"
            onClick={() => {
              setTool("hline");
              setPendingDraw(null);
            }}
          >
            <IconMinus size={17} />
          </button>
          <button
            type="button"
            className="tv-rail-btn"
            title="Clear all drawings"
            disabled={drawings.length === 0 && !pendingDraw}
            onClick={() => {
              setDrawings([]);
              setPendingDraw(null);
            }}
          >
            <IconTrash size={17} />
          </button>
        </aside>

        <section className="panel tv-main">
          <div className="tv-header">
            <div className="tv-header-search">
              <SymbolSearch
                placeholder="Search stock, index, crypto..."
                onPick={(r) => selectSymbol(r.key)}
              />
            </div>
            <div className="tv-price-block">
              <div className="tv-symbol-line">
                <strong>{niceLabel(symbol)}</strong>
                <span title={chart?.name}>
                  {chart?.name ?? ""}
                  {chart?.exchange ? ` · ${chart.exchange}` : ""}
                </span>
              </div>
              <div className="tv-price-line">
                <strong className={priceReady ? (up ? "val-pos" : "val-neg") : ""}>
                  {priceReady ? formatPrice(chart!.price, currency) : "…"}
                </strong>
                {priceReady && (
                  <span className={up ? "val-pos" : "val-neg"}>
                    {up ? "+" : ""}
                    {formatPrice(Math.abs(chart!.change), currency)} (
                    {up ? "+" : ""}
                    {chart!.changePct.toFixed(2)}%)
                  </span>
                )}
              </div>
            </div>
            <div className="tv-badges">
              {chart?.is24x7 && (
                <span className="tv-badge live">24/7 market</span>
              )}
              <span className="tv-badge">Yahoo · delayed</span>
              <button
                type="button"
                className={`tv-tool ${proMode ? "active" : ""}`}
                onClick={() => setProMode((v) => !v)}
                title="Switch between Standard Chart and TradingView Pro Tools (Fib, Ruler, Long Pos, Heikin Ashi, TV.com Live)"
              >
                {proMode ? "Standard View" : "TradingView Pro Tools"}
              </button>
              <button
                type="button"
                className={`tv-live ${autoRefresh ? "on" : ""}`}
                onClick={() => setAutoRefresh((v) => !v)}
                title="Auto refresh the chart every 5 seconds"
              >
                <i />
                {autoRefresh ? "LIVE · 5s" : "Paused"}
              </button>
            </div>
          </div>

          {proMode ? (
            <TradingViewProChart
              symbol={niceLabel(symbol)}
              exchange={chart?.exchange ?? "NSE"}
              timeframe={
                timeframe === "1m" ||
                timeframe === "5m" ||
                timeframe === "15m" ||
                timeframe === "1d"
                  ? timeframe
                  : "1d"
              }
              onTimeframeChange={(tf) => setTimeframe(tf)}
              candles={(chart?.candles ?? []).map(
                (b): ProChartCandle => ({
                  id: String(b.time),
                  timestampUtc: new Date(b.time * 1000).toISOString(),
                  open: b.open,
                  high: b.high,
                  low: b.low,
                  close: b.close,
                  volume: b.volume ?? 0,
                  dataStatus: chart?.dataStatus ?? "DELAYED",
                  source: chart?.source ?? "YAHOO_FINANCE",
                }),
              )}
            />
          ) : (
            <>
              <div className="tv-toolbar">
            <div className="tv-group" role="group" aria-label="Timeframe">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  className={`tv-tf ${timeframe === tf.id ? "active" : ""}`}
                  onClick={() => setTimeframe(tf.id)}
                >
                  {tf.label}
                </button>
              ))}
            </div>
            <span className="tv-sep" />
            <div className="tv-group" role="group" aria-label="Chart type">
              {CHART_TYPES.map((ct) => (
                <button
                  key={ct.id}
                  type="button"
                  className={`tv-tool ${chartType === ct.id ? "active" : ""}`}
                  onClick={() => setChartType(ct.id)}
                >
                  {ct.id === "candles" ? (
                    <IconChartCandle size={14} />
                  ) : (
                    <IconChartLine size={14} />
                  )}
                  {ct.label}
                </button>
              ))}
            </div>
            <span className="tv-sep" />
            <div className="tv-group" role="group" aria-label="Indicators">
              {INDICATORS.map((ind) => {
                const disabled = Boolean(ind.intradayOnly) && !intraday;
                return (
                  <button
                    key={ind.id}
                    type="button"
                    disabled={disabled}
                    title={
                      disabled
                        ? "VWAP works on intraday timeframes only"
                        : `Toggle ${ind.label}`
                    }
                    className={`tv-ind ${indicators[ind.id] ? "active" : ""}`}
                    onClick={() =>
                      setIndicators((prev) => ({
                        ...prev,
                        [ind.id]: !prev[ind.id],
                      }))
                    }
                  >
                    {indicators[ind.id] ? "✓ " : "+ "}
                    {ind.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="tv-chart-box">
            <div className="tv-chart-host" ref={hostRef} />
            {tool !== "cursor" && (
              <div
                className="tv-draw-layer"
                onClick={handleDrawClick}
                title={
                  tool === "hline"
                    ? "Click the chart to place a horizontal line"
                    : "Click two points to draw a trendline"
                }
              />
            )}
            <svg
              className="tv-draw-svg"
              data-tick={drawTick}
              aria-hidden="true"
            >
              {drawingEls}
            </svg>
            {(isLoading || !chart) && !error && (
              <div className="tv-chart-status">Loading chart data...</div>
            )}
            {error && (
              <div className="tv-chart-status error">
                Could not load chart:{" "}
                {error instanceof Error ? error.message : "unknown error"}
              </div>
            )}
            {!isLoading && !error && chart && bars.length === 0 && (
              <div className="tv-chart-status">
                No candles found for this symbol and timeframe.
              </div>
            )}
          </div>
            </>
          )}

          <div className="tv-foot">
            <div className="tv-legend">
              {lastBar ? (
                <>
                  <span>
                    O <strong>{lastBar.open}</strong>
                  </span>
                  <span>
                    H <strong>{lastBar.high}</strong>
                  </span>
                  <span>
                    L <strong>{lastBar.low}</strong>
                  </span>
                  <span>
                    C{" "}
                    <strong className={lastBar.close >= lastBar.open ? "val-pos" : "val-neg"}>
                      {lastBar.close}
                    </strong>
                  </span>
                  <span>
                    Vol <strong>{formatVolume(lastBar.volume)}</strong>
                  </span>
                  <span>
                    Bars <strong>{bars.length}</strong>
                  </span>
                </>
              ) : (
                <span>Waiting for candles...</span>
              )}
            </div>
            <span className="tv-credit">
              Charts: TradingView Lightweight Charts (open source) · Data:
              Yahoo Finance, delayed.
            </span>
          </div>
        </section>

        <WatchlistPanel
          activeSymbol={symbol}
          autoRefresh={autoRefresh}
          onSelect={selectSymbol}
        />
      </div>

      <div className="disclaimer tv-disclaimer">
        <IconShieldCheck size={15} /> Free Yahoo Finance data is delayed and
        not an exchange real-time feed. NSE/BSE trade during market hours only.
        Crypto, forex, gold and crude price 24/7. Charts are for study, not
        investment advice.
      </div>
    </div>
  );
}
