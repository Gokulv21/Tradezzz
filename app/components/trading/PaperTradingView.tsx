import { useEffect, useRef, useState } from "react";
import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconCloudDownload,
  IconPlayerPlay,
  IconPlayerStop,
  IconReceipt,
  IconRefresh,
  IconShieldCheck,
  IconWallet,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

interface PaperPositionRow {
  id: string;
  instrumentId: string;
  symbol: string;
  exchange: string;
  qty: number;
  avgEntryPrice: number;
  markPrice: number;
  unrealizedPnlInr: number;
  dataStatus: string;
}

interface PaperOrderRow {
  id: string;
  symbol: string;
  side: "BUY" | "SELL";
  qty: number;
  fillPrice: number;
  chargesInr: number;
  realizedPnlInr: number;
  dataStatus: string;
  createdAt: string;
}

export default function PaperTradingView() {
  const { data: portfolio, isLoading } = useActionQuery(
    "get-paper-portfolio",
    {},
  );
  const { data: instrumentsData } = useActionQuery("list-instruments", {
    exchange: "ALL",
    segment: "EQ",
    query: "",
    limit: 50,
  });

  const initMutation = useActionMutation("init-paper-account");
  const orderMutation = useActionMutation("place-paper-order");
  const syncYahooMutation = useActionMutation("sync-yahoo-market-data");
  const autoPilotMutation = useActionMutation("run-paper-autopilot");

  const [autoLoopActive, setAutoLoopActive] = useState(false);
  const [lastCycleInfo, setLastCycleInfo] = useState<string>("");
  const autoPilotRef = useRef(autoPilotMutation);
  autoPilotRef.current = autoPilotMutation;

  const runAutoPilotCycle = () => {
    autoPilotRef.current.mutate(
      { syncLiveFirst: true, timeframe: "1d", maxInstruments: 10, maxNewEntries: 2 },
      {
        onSuccess: (res: {
          syncedInstruments?: number;
          entries?: Array<{ symbol: string; qty: number; fillPrice: number }>;
          exits?: Array<{ symbol: string; reason: string; realizedPnlInr: number }>;
        }) => {
          const buys = res.entries?.length ?? 0;
          const sells = res.exits?.length ?? 0;
          const msg = `Synced ${res.syncedInstruments ?? 0} NSE stocks · ${buys} auto-buy(s), ${sells} auto-exit(s)`;
          setLastCycleInfo(msg);
          toast.success(msg);
        },
        onError: (err) => {
          setAutoLoopActive(false);
          toast.error(err instanceof Error ? err.message : "Auto-Pilot paused");
        },
      },
    );
  };

  useEffect(() => {
    if (!autoLoopActive) return;
    const timer = setInterval(() => {
      if (!autoPilotRef.current.isPending) {
        runAutoPilotCycle();
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, [autoLoopActive]);

  const handleSyncFreeData = () => {
    syncYahooMutation.mutate(
      { timeframe: "1d", limit: 10 },
      {
        onSuccess: (res: {
          syncedInstruments?: number;
          totalCandlesInserted?: number;
        }) => {
          toast.success(
            `Synced ${res.syncedInstruments ?? 0} NSE stocks (${res.totalCandlesInserted ?? 0} candles) via Yahoo Finance.`,
          );
        },
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : "Sync failed"),
      },
    );
  };

  const instruments = (instrumentsData?.items ?? []) as Array<{
    id: string;
    symbol: string;
    exchange: string;
    name: string;
  }>;

  const [startingCap, setStartingCap] = useState(100000);
  const [selectedId, setSelectedId] = useState("");
  const activeId = selectedId || instruments[0]?.id || "";
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [qty, setQty] = useState(5);

  const handleInit = () => {
    initMutation.mutate(
      { startingCapitalInr: Number(startingCap) },
      {
        onSuccess: () => toast.success("Virtual paper account initialized."),
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : "Reset failed"),
      },
    );
  };

  const handlePlaceOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    orderMutation.mutate(
      {
        instrumentId: activeId,
        side,
        qty: Number(qty),
        stopLoss: 0,
        target1: 0,
      },
      {
        onSuccess: (res: {
          symbol?: string;
          side?: string;
          qty?: number;
          fillPrice?: number;
        }) => {
          toast.success(
            `Paper ${res.side} filled: ${res.qty} ${res.symbol} @ ₹${res.fillPrice}`,
          );
        },
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : "Order failed"),
      },
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const account = portfolio?.account;
  const positions = (portfolio?.positions ?? []) as PaperPositionRow[];
  const orders = (portfolio?.orders ?? []) as PaperOrderRow[];

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> ISOLATED PAPER TRADING
          </div>
          <h1>
            Paper trading<span className="heading-dot">.</span>
          </h1>
          <p>
            Practice with virtual INR, realistic slippage, and NSE statutory
            charges. Completely separate from real broker execution.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={10000}
            step={10000}
            value={startingCap}
            onChange={(e) => setStartingCap(Number(e.target.value))}
            className="w-32 rounded-lg border border-border bg-background px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={handleInit}
            disabled={initMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            <IconRefresh size={14} />
            {account ? "Reset virtual account" : "Start virtual account"}
          </button>
        </div>
      </div>

      <section className="panel space-y-3 border-primary/30 bg-primary/5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="eyebrow">ZERO-COST AUTO-PILOT (YAHOO .NS)</div>
            <h2 className="text-base font-bold">
              1-Click Automated Paper Trading
            </h2>
            <p className="text-xs text-muted-foreground">
              Fetches free NSE prices globally (no Indian IP or broker key
              needed), checks Stop-Loss/Target exits, and places risk-checked
              virtual trades automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSyncFreeData}
              disabled={syncYahooMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              <IconCloudDownload size={15} />
              {syncYahooMutation.isPending
                ? "Syncing NSE..."
                : "Sync Free NSE Prices"}
            </button>
            <button
              type="button"
              onClick={runAutoPilotCycle}
              disabled={autoPilotMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
            >
              <IconPlayerPlay size={15} />
              {autoPilotMutation.isPending
                ? "Running Auto-Pilot..."
                : "Run Auto-Pilot Once"}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !autoLoopActive;
                setAutoLoopActive(next);
                if (next && !autoPilotMutation.isPending) {
                  runAutoPilotCycle();
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${
                autoLoopActive
                  ? "bg-destructive text-destructive-foreground"
                  : "border border-border bg-background hover:bg-muted"
              }`}
            >
              {autoLoopActive ? (
                <>
                  <IconPlayerStop size={15} /> Stop Auto-Loop (60s)
                </>
              ) : (
                <>
                  <IconPlayerPlay size={15} /> Start Auto-Loop (60s)
                </>
              )}
            </button>
          </div>
        </div>
        {lastCycleInfo && (
          <div className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
            Last Auto-Pilot cycle: <strong>{lastCycleInfo}</strong>
          </div>
        )}
      </section>

      {!account ? (
        <section className="panel space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <IconWallet size={18} className="text-primary" /> Virtual paper
            account not initialized yet
          </div>
          <p className="text-xs text-muted-foreground">
            Click &ldquo;Start virtual account&rdquo; above to allocate virtual
            INR and begin paper trading against stored OHLCV prices.
          </p>
        </section>
      ) : (
        <>
          <div className="metrics-grid">
            <div className="metric-card">
              <div className="metric-top">
                <span>Total virtual equity</span>
              </div>
              <div className="metric-value">
                ₹{Number(portfolio?.totalEquityInr ?? 0).toLocaleString("en-IN")}
              </div>
              <div className="metric-foot">
                Start: ₹
                {Number(account.startingCapitalInr).toLocaleString("en-IN")}
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-top">
                <span>Available virtual cash</span>
              </div>
              <div className="metric-value">
                ₹{Number(account.cashBalanceInr).toLocaleString("en-IN")}
              </div>
              <div className="metric-foot">Isolated from real funds</div>
            </div>
            <div className="metric-card">
              <div className="metric-top">
                <span>Realized / Unrealized P&amp;L</span>
              </div>
              <div className="metric-value text-lg">
                ₹{account.realizedPnlInr} / ₹{portfolio?.unrealizedPnlInr ?? 0}
              </div>
              <div className="metric-foot">Net of simulated charges</div>
            </div>
            <div className="metric-card">
              <div className="metric-top">
                <span>Total simulated charges</span>
              </div>
              <div className="metric-value">₹{account.totalChargesInr}</div>
              <div className="metric-foot">NSE STT, stamp, GST &amp; txn</div>
            </div>
          </div>

          <section className="panel space-y-4">
            <div className="section-head">
              <div>
                <div className="eyebrow">SIMULATED ORDER TICKET</div>
                <h2>Place paper order</h2>
              </div>
            </div>

            <form
              onSubmit={handlePlaceOrder}
              className="flex flex-wrap items-center gap-3"
            >
              <select
                value={activeId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="min-w-[220px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {instruments.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.symbol} ({inst.exchange})
                  </option>
                ))}
              </select>

              <select
                value={side}
                onChange={(e) => setSide(e.target.value as "BUY" | "SELL")}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="BUY">BUY</option>
                <option value="SELL">SELL</option>
              </select>

              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="w-24 rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />

              <button
                type="submit"
                disabled={orderMutation.isPending || !activeId}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
              >
                {orderMutation.isPending ? "Simulating..." : `Paper ${side}`}
              </button>
            </form>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="panel space-y-3">
              <h2>Open paper positions ({positions.length})</h2>
              {positions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No open paper positions.
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {positions.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                    >
                      <div>
                        <strong>{p.symbol}</strong> · {p.qty} shares @ ₹
                        {p.avgEntryPrice}
                        <div className="text-muted-foreground">
                          Mark: ₹{p.markPrice} ({p.dataStatus})
                        </div>
                      </div>
                      <div
                        className={`font-semibold ${
                          p.unrealizedPnlInr >= 0
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {p.unrealizedPnlInr >= 0 ? "+" : ""}₹{p.unrealizedPnlInr}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel space-y-3">
              <div className="flex items-center gap-2">
                <IconReceipt size={18} />
                <h2>Paper order history ({orders.length})</h2>
              </div>
              {orders.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No paper orders placed yet.
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto text-xs">
                  {orders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                    >
                      <div>
                        <strong>
                          {o.side} {o.qty} {o.symbol}
                        </strong>{" "}
                        @ ₹{o.fillPrice}
                        <div className="text-muted-foreground">
                          Charges: ₹{o.chargesInr} · {o.dataStatus}
                        </div>
                      </div>
                      <div className="font-semibold">
                        {o.side === "SELL"
                          ? `PnL: ₹${o.realizedPnlInr}`
                          : "FILLED"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      <div className="disclaimer">
        <IconShieldCheck size={15} /> Paper trading uses virtual capital only
        and never submits orders to any real broker.
      </div>
    </div>
  );
}
