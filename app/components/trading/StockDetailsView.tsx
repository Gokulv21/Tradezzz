import { useState } from "react";
import { useSearchParams, Link } from "react-router";
import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconArrowLeft,
  IconBolt,
  IconChartCandle,
  IconCloudDownload,
  IconShieldCheck,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import TradingViewProChart from "@/components/trading/TradingViewProChart";

interface CandleRow {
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

export default function StockDetailsView() {
  const [params, setParams] = useSearchParams();
  const { data: listData } = useActionQuery("list-instruments", {
    exchange: "ALL",
    segment: "ALL",
    query: "",
    limit: 50,
  });

  const instruments = (listData?.items ?? []) as Array<{
    id: string;
    symbol: string;
    exchange: string;
    name: string;
  }>;
  const instrumentId = params.get("instrumentId") || instruments[0]?.id || "";
  const [timeframe, setTimeframe] = useState<"1m" | "5m" | "15m" | "1d">("1d");

  const { data, isLoading } = useActionQuery(
    "get-instrument-candles",
    { instrumentId: instrumentId || "none", timeframe, limit: 250 },
    { enabled: Boolean(instrumentId) },
  );

  const { data: signalsData } = useActionQuery("list-signals", { limit: 20 });
  const analyzeMutation = useActionMutation("analyze-instrument");
  const syncYahooMutation = useActionMutation("sync-yahoo-market-data");

  const handleAnalyze = () => {
    if (!instrumentId) return;
    analyzeMutation.mutate(
      { instrumentId, timeframe, userHoldsInstrument: false },
      {
        onSuccess: (res: { symbol?: string; decision?: string }) => {
          toast.success(`${res.symbol}: ${res.decision}`);
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Analysis failed");
        },
      },
    );
  };

  const handleSyncFree = () => {
    if (!instrumentId) return;
    syncYahooMutation.mutate(
      { instrumentIds: [instrumentId], timeframe, limit: 1 },
      {
        onSuccess: (res: { totalCandlesInserted?: number }) => {
          toast.success(
            `Synced ${res.totalCandlesInserted ?? 0} candles from Yahoo Finance.`,
          );
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Sync failed");
        },
      },
    );
  };

  const candles = (data?.candles ?? []) as CandleRow[];
  const latest = candles[candles.length - 1];
  const latestSignal = (
    (signalsData?.items ?? []) as Array<{
      instrumentId: string;
      decision: string;
      entryMin: number;
      entryMax: number;
      stopLoss: number;
      target1: number;
      target2: number;
    }>
  ).find((s) => s.instrumentId === instrumentId);

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> STOCK DETAILS &amp; OHLCV HISTORY
          </div>
          <h1>
            {data?.instrument?.symbol ?? "Stock details"}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            {data?.instrument
              ? `${data.instrument.name} (${data.instrument.exchange} · ${data.instrument.sector})`
              : "Select an instrument to inspect stored OHLCV candles and run quant analysis."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/market-scanner"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium"
          >
            <IconArrowLeft size={15} /> Scanner
          </Link>
          <button
            type="button"
            onClick={handleSyncFree}
            disabled={!instrumentId || syncYahooMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium disabled:opacity-50"
          >
            <IconCloudDownload size={15} />
            {syncYahooMutation.isPending ? "Syncing..." : "Sync Yahoo .NS"}
          </button>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!instrumentId || analyzeMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground disabled:opacity-50"
          >
            <IconBolt size={15} />
            {analyzeMutation.isPending ? "Analyzing..." : "Analyze now"}
          </button>
        </div>
      </div>

      <section className="panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <select
            value={instrumentId}
            onChange={(e) => setParams({ instrumentId: e.target.value })}
            className="min-w-[260px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {instruments.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.symbol} ({inst.exchange}) — {inst.name}
              </option>
            ))}
          </select>

          <div className="text-xs text-muted-foreground">
            Stored candles: <strong>{candles.length}</strong> · Data status:{" "}
            <strong>{data?.dataStatus ?? "UNAVAILABLE"}</strong>
          </div>
        </div>

        {isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : candles.length === 0 ? (
          <div className="signal-empty">
            <span>
              <IconChartCandle size={23} />
            </span>
            <div>
              <strong>No OHLCV candles stored yet</strong>
              <p>
                Import verified historical candles (or load SIMULATED test
                candles in Trading Signals) before running analysis.
              </p>
            </div>
          </div>
        ) : (
          <>
            <TradingViewProChart
              symbol={data?.instrument?.symbol ?? "STOCK"}
              exchange={data?.instrument?.exchange ?? "NSE"}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              candles={candles}
              signal={latestSignal ?? null}
            />

            {latest && (
              <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:grid-cols-5">
                <div>
                  <span className="text-muted-foreground">Latest Close</span>
                  <div className="text-sm font-bold">₹{latest.close}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Open</span>
                  <div className="font-semibold">₹{latest.open}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">High / Low</span>
                  <div className="font-semibold">
                    ₹{latest.high} / ₹{latest.low}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Volume</span>
                  <div className="font-semibold">
                    {latest.volume.toLocaleString("en-IN")}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Source</span>
                  <div className="font-semibold">{latest.source}</div>
                </div>
              </div>
            )}

            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3">Date (UTC)</th>
                    <th className="py-2 pr-3">Open</th>
                    <th className="py-2 pr-3">High</th>
                    <th className="py-2 pr-3">Low</th>
                    <th className="py-2 pr-3">Close</th>
                    <th className="py-2 pr-3">Volume</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[...candles].reverse().slice(0, 30).map((c) => (
                    <tr key={c.id} className="border-b border-border/50">
                      <td className="py-1.5 pr-3">
                        {c.timestampUtc.slice(0, 10)}
                      </td>
                      <td className="py-1.5 pr-3">₹{c.open}</td>
                      <td className="py-1.5 pr-3">₹{c.high}</td>
                      <td className="py-1.5 pr-3">₹{c.low}</td>
                      <td className="py-1.5 pr-3 font-semibold">₹{c.close}</td>
                      <td className="py-1.5 pr-3">
                        {c.volume.toLocaleString("en-IN")}
                      </td>
                      <td className="py-1.5">{c.dataStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="disclaimer">
          <IconShieldCheck size={15} /> Tradezzz displays only verified or
          explicitly-labelled SIMULATED candles.
        </div>
      </section>
    </div>
  );
}
