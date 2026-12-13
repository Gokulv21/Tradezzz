import { useState } from "react";
import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconDatabaseImport,
  IconFlask,
  IconShieldCheck,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

interface BacktestRow {
  id: string;
  symbol: string;
  exchange: string;
  strategyName: string;
  initialCapitalInr: number;
  finalCapitalInr: number;
  totalReturnPct: number;
  cagrPct: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  sortinoRatio: number;
  totalTrades: number;
  totalChargesInr: number;
  oosReturnPct: number;
  monteCarloP95DdPct: number;
  dataStatus: string;
  createdAt: string;
}

function buildBacktestSample110(base = 1000) {
  const out = [];
  let price = base;
  for (let i = 0; i < 110; i++) {
    const wave = i < 70 ? 5 : i < 85 ? -8 : 10;
    const open = Number(price.toFixed(2));
    const close = Number(Math.max(100, price + wave).toFixed(2));
    const high = Number((Math.max(open, close) + 4).toFixed(2));
    const low = Number((Math.min(open, close) - 4).toFixed(2));
    const volume = i % 7 === 0 ? 220000 : 120000;
    out.push({
      timestampUtc: new Date(Date.UTC(2025, 0, 1 + i)).toISOString(),
      open,
      high,
      low,
      close,
      volume,
    });
    price = close;
  }
  return out;
}

export default function BacktestingView() {
  const { data: instrumentsData } = useActionQuery("list-instruments", {
    exchange: "ALL",
    segment: "EQ",
    query: "",
    limit: 50,
  });
  const { data: backtestsData, isLoading } = useActionQuery("list-backtests", {
    limit: 20,
  });

  const importCandles = useActionMutation("import-historical-candles");
  const runBacktest = useActionMutation("run-backtest");

  const instruments = (instrumentsData?.items ?? []) as Array<{
    id: string;
    symbol: string;
    exchange: string;
    name: string;
  }>;
  const [selectedId, setSelectedId] = useState("");
  const activeId = selectedId || instruments[0]?.id || "";
  const [strategyName, setStrategyName] = useState<
    | "MULTI_STRATEGY_CONSENSUS"
    | "TREND_EMA_ADX"
    | "MOMENTUM_RSI_ROC"
    | "BREAKOUT_DONCHIAN_VOL"
    | "MEAN_REV_BB_RSI"
  >("TREND_EMA_ADX");
  const [capital, setCapital] = useState(100000);

  const handleLoadSample = () => {
    if (!activeId) return;
    importCandles.mutate(
      {
        instrumentId: activeId,
        timeframe: "1d",
        dataStatus: "SIMULATED",
        source: "EXPLICIT_BACKTEST_SAMPLE",
        candles: buildBacktestSample110(1000),
      },
      {
        onSuccess: (res: { inserted?: number; symbol?: string }) => {
          toast.success(
            `Loaded ${res.inserted ?? 0} SIMULATED candles for ${res.symbol}.`,
          );
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Import failed");
        },
      },
    );
  };

  const handleRun = () => {
    if (!activeId) {
      toast.error("Sync NSE/BSE instruments in Market Scanner first.");
      return;
    }
    runBacktest.mutate(
      {
        instrumentId: activeId,
        strategyName,
        timeframe: "1d",
        initialCapitalInr: Number(capital),
        slippageBps: 10,
      },
      {
        onSuccess: (res: { symbol?: string; totalReturnPct?: number }) => {
          toast.success(
            `Backtest finished for ${res.symbol}: ${res.totalReturnPct}% return`,
          );
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Backtest failed");
        },
      },
    );
  };

  const rows = (backtestsData?.items ?? []) as BacktestRow[];

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> ZERO-LOOKAHEAD VALIDATION
          </div>
          <h1>
            Backtesting<span className="heading-dot">.</span>
          </h1>
          <p>
            Next-bar open fills, 10 bps slippage, NSE statutory charges,
            out-of-sample split, and Monte Carlo drawdown.
          </p>
        </div>
      </div>

      <section className="panel space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={activeId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="min-w-[220px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {instruments.length === 0 ? (
              <option value="">No instruments — sync in Market Scanner</option>
            ) : (
              instruments.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.symbol} ({inst.exchange})
                </option>
              ))
            )}
          </select>

          <select
            value={strategyName}
            onChange={(e) =>
              setStrategyName(e.target.value as typeof strategyName)
            }
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="TREND_EMA_ADX">Trend Following (EMA + ADX)</option>
            <option value="MULTI_STRATEGY_CONSENSUS">
              Multi-Strategy Consensus
            </option>
            <option value="MOMENTUM_RSI_ROC">Momentum (RSI + ROC)</option>
            <option value="BREAKOUT_DONCHIAN_VOL">
              Breakout (Donchian + Vol)
            </option>
            <option value="MEAN_REV_BB_RSI">Mean Reversion (BB + RSI)</option>
          </select>

          <input
            type="number"
            min={10000}
            step={5000}
            value={capital}
            onChange={(e) => setCapital(Number(e.target.value))}
            className="w-36 rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />

          <button
            type="button"
            onClick={handleRun}
            disabled={!activeId || runBacktest.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            <IconFlask size={16} />
            {runBacktest.isPending ? "Running..." : "Run backtest"}
          </button>

          <button
            type="button"
            onClick={handleLoadSample}
            disabled={!activeId || importCandles.isPending}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <IconDatabaseImport size={15} />
            Load SIMULATED 110d sample
          </button>
        </div>
      </section>

      <section className="panel space-y-4">
        <div className="section-head">
          <div>
            <div className="eyebrow">VALIDATION REPORTS</div>
            <h2>Backtest history</h2>
          </div>
        </div>

        {isLoading ? (
          <Skeleton className="h-36 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No backtests run yet. Select an instrument with &ge;60 stored
            candles and click &ldquo;Run backtest&rdquo;.
          </p>
        ) : (
          <div className="space-y-3">
            {rows.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-border p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <strong className="text-base">{r.symbol}</strong>
                    <span className="text-xs text-muted-foreground">
                      {r.strategyName}
                    </span>
                    <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium">
                      {r.dataStatus}
                    </span>
                  </div>
                  <div className="text-sm font-bold">
                    {r.totalReturnPct >= 0 ? "+" : ""}
                    {r.totalReturnPct}% (₹
                    {r.finalCapitalInr.toLocaleString("en-IN")})
                  </div>
                </div>

                <div className="grid gap-3 text-xs sm:grid-cols-6">
                  <div>
                    <span className="text-muted-foreground">Win rate</span>
                    <div className="font-semibold">{r.winRatePct}%</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Profit factor</span>
                    <div className="font-semibold">{r.profitFactor}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Max DD</span>
                    <div className="font-semibold text-rose-600">
                      -{r.maxDrawdownPct}%
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      Sharpe / Sortino
                    </span>
                    <div className="font-semibold">
                      {r.sharpeRatio} / {r.sortinoRatio}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">OOS Return</span>
                    <div className="font-semibold">{r.oosReturnPct}%</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      MC P95 DD / Costs
                    </span>
                    <div className="font-semibold">
                      {r.monteCarloP95DdPct}% / ₹{r.totalChargesInr}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="disclaimer">
          <IconShieldCheck size={15} /> Backtested performance is historical or
          simulated and never guarantees future performance.
        </div>
      </section>
    </div>
  );
}
