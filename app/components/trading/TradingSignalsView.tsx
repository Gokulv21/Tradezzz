import { useState } from "react";
import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconBolt,
  IconChartDots3,
  IconDatabaseImport,
  IconShieldCheck,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

interface InstrumentOption {
  id: string;
  symbol: string;
  exchange: string;
  name: string;
  segment: string;
}

interface SignalRow {
  id: string;
  symbol: string;
  exchange: string;
  decision: "BUY" | "SELL" | "HOLD" | "NO_TRADE";
  strategyName: string;
  strategyVersion: string;
  marketRegime: string;
  currentPrice: number;
  entryMin: number;
  entryMax: number;
  stopLoss: number;
  target1: number;
  target2: number;
  suggestedQty: number;
  riskRewardRatio: number;
  estimatedChargesInr: number;
  reasonsJson: string;
  riskWarningsJson: string;
  dataStatus: string;
  dataTimestamp: string;
}

function buildExplicitSimulatedSample(base = 1250) {
  const out = [];
  let price = base;
  for (let i = 0; i < 65; i++) {
    const step = i < 58 ? 4 : 14;
    const open = Number(price.toFixed(2));
    const close = Number((price + step).toFixed(2));
    const high = Number((close + 3.5).toFixed(2));
    const low = Number((open - 2).toFixed(2));
    const volume = i < 64 ? 120000 : 280000;
    const ts = new Date(Date.UTC(2026, 0, 1 + i)).toISOString();
    out.push({ timestampUtc: ts, open, high, low, close, volume });
    price = close;
  }
  return out;
}

export default function TradingSignalsView() {
  const { data: instrumentsData } = useActionQuery("list-instruments", {
    exchange: "ALL",
    segment: "EQ",
    query: "",
    limit: 50,
  });
  const { data: signalsData, isLoading } = useActionQuery("list-signals", {
    limit: 30,
  });

  const importCandles = useActionMutation("import-historical-candles");
  const analyzeMutation = useActionMutation("analyze-instrument");

  const instruments = (instrumentsData?.items ?? []) as InstrumentOption[];
  const [selectedInstrumentId, setSelectedInstrumentId] = useState("");
  const activeId = selectedInstrumentId || instruments[0]?.id || "";

  const handleLoadSimulatedSample = () => {
    if (!activeId) {
      toast.error("Sync the NSE/BSE instrument registry in Market Scanner first.");
      return;
    }
    importCandles.mutate(
      {
        instrumentId: activeId,
        timeframe: "1d",
        dataStatus: "SIMULATED",
        source: "EXPLICIT_SAMPLE_TEST",
        candles: buildExplicitSimulatedSample(1250),
      },
      {
        onSuccess: (res: { symbol?: string; inserted?: number }) => {
          toast.success(
            `Loaded ${res.inserted ?? 0} explicitly-labelled SIMULATED candles for ${res.symbol}.`,
          );
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Import failed");
        },
      },
    );
  };

  const handleAnalyze = () => {
    if (!activeId) {
      toast.error("Select an instrument first.");
      return;
    }
    analyzeMutation.mutate(
      { instrumentId: activeId, timeframe: "1d", userHoldsInstrument: false },
      {
        onSuccess: (res: { symbol?: string; decision?: string }) => {
          toast.success(
            `Analysis complete for ${res.symbol}: ${res.decision}`,
          );
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Analysis failed");
        },
      },
    );
  };

  const signals = (signalsData?.items ?? []) as SignalRow[];

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> QUANTITATIVE DECISION ENGINE
          </div>
          <h1>
            Trading signals
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Multi-strategy decisions (Trend, Momentum, Breakout, Mean
            Reversion) gated by the independent Risk Engine.
          </p>
        </div>
      </div>

      <section className="panel space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={activeId}
            onChange={(e) => setSelectedInstrumentId(e.target.value)}
            className="min-w-[240px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {instruments.length === 0 ? (
              <option value="">No instruments — sync in Market Scanner</option>
            ) : (
              instruments.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.symbol} ({inst.exchange}) — {inst.name}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzeMutation.isPending || !activeId}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            <IconBolt size={16} />
            {analyzeMutation.isPending ? "Analyzing..." : "Run quant analysis"}
          </button>

          <button
            type="button"
            onClick={handleLoadSimulatedSample}
            disabled={importCandles.isPending || !activeId}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <IconDatabaseImport size={15} />
            Load SIMULATED test candles (65d)
          </button>
        </div>

        <div className="text-xs text-muted-foreground">
          If an instrument has fewer than 50 stored candles, the engine strictly
          returns <strong>NO_TRADE</strong>. Sample candles are explicitly
          tagged <code>SIMULATED</code> and never presented as live market data.
        </div>
      </section>

      <section className="panel space-y-4">
        <div className="section-head">
          <div>
            <div className="eyebrow">DECISION LEDGER</div>
            <h2>Evaluated signals</h2>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : signals.length === 0 ? (
          <div className="signal-empty">
            <span>
              <IconChartDots3 size={23} />
            </span>
            <div>
              <strong>No signals generated yet</strong>
              <p>
                Select an instrument above and click &ldquo;Run quant
                analysis&rdquo; to evaluate strategies and risk limits.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {signals.map((sig) => {
              let reasons: string[] = [];
              let warnings: string[] = [];
              try {
                reasons = JSON.parse(sig.reasonsJson || "[]");
                warnings = JSON.parse(sig.riskWarningsJson || "[]");
              } catch {
                // ignore
              }
              const badgeClass =
                sig.decision === "BUY"
                  ? "bg-emerald-50 text-emerald-700"
                  : sig.decision === "SELL"
                    ? "bg-rose-50 text-rose-700"
                    : "bg-muted text-muted-foreground";
              return (
                <div
                  key={sig.id}
                  className="rounded-xl border border-border p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <strong className="text-base">{sig.symbol}</strong>
                      <span className="text-xs text-muted-foreground">
                        {sig.exchange} · {sig.marketRegime}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                      >
                        {sig.decision}
                      </span>
                      <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium">
                        Data: {sig.dataStatus}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {sig.strategyName} v{sig.strategyVersion}
                    </div>
                  </div>

                  {sig.decision === "BUY" || sig.decision === "SELL" ? (
                    <div className="grid gap-3 pt-1 text-xs sm:grid-cols-6">
                      <div>
                        <span className="text-muted-foreground">Entry</span>
                        <div className="font-semibold">
                          ₹{sig.entryMin}–₹{sig.entryMax}
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Stop-loss</span>
                        <div className="font-semibold text-rose-600">
                          ₹{sig.stopLoss}
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Target 1</span>
                        <div className="font-semibold text-emerald-600">
                          ₹{sig.target1}
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Target 2</span>
                        <div className="font-semibold text-emerald-600">
                          ₹{sig.target2}
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Qty</span>
                        <div className="font-semibold">
                          {sig.suggestedQty} shares
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">
                          Est. Charges
                        </span>
                        <div className="font-semibold">
                          ₹{sig.estimatedChargesInr}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {reasons.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-muted-foreground">
                      {reasons.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  )}

                  {warnings.length > 0 && (
                    <div className="text-xs text-amber-700">
                      {warnings.join(" · ")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="disclaimer">
          <IconShieldCheck size={15} /> Signals are informational, never
          guarantee profits, and require explicit Mode B user confirmation
          before any order.
        </div>
      </section>
    </div>
  );
}
