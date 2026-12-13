import { useState } from "react";
import { Link } from "react-router";
import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconBolt,
  IconDatabaseImport,
  IconRadar,
  IconSearch,
  IconShieldCheck,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

interface InstrumentRow {
  id: string;
  symbol: string;
  exchange: string;
  segment: string;
  name: string;
  sector: string;
  tickSize: number;
  lotSize: number;
}

export default function MarketScannerView() {
  const [exchange, setExchange] = useState<"ALL" | "NSE" | "BSE">("ALL");
  const [segment, setSegment] = useState<"ALL" | "EQ" | "IDX">("ALL");
  const [query, setQuery] = useState("");

  const { data, isLoading } = useActionQuery("list-instruments", {
    exchange,
    segment,
    query,
    limit: 100,
  });

  const seedMutation = useActionMutation("seed-nse-instruments");
  const scanMutation = useActionMutation("run-market-scanner");

  const handleScan = () => {
    scanMutation.mutate(
      { timeframe: "1d", limit: 30 },
      {
        onSuccess: (res: { scannedCount?: number }) => {
          toast.success(
            `Scanned ${res.scannedCount ?? 0} instruments with stored OHLCV history.`,
          );
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Scan failed");
        },
      },
    );
  };

  const handleSeed = () => {
    seedMutation.mutate(
      {},
      {
        onSuccess: (res) => {
          toast.success(
            `Registry synced: ${res.inserted} added, ${res.updated} updated (${res.total} total).`,
          );
        },
        onError: (err) => {
          toast.error(
            err instanceof Error ? err.message : "Failed to sync registry",
          );
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> INSTRUMENT REGISTRY &amp; SCANNER
          </div>
          <h1>
            Indian market universe
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Verified NSE/BSE cash-equity and benchmark metadata. Live OHLCV
            scanning activates once a licensed market-data adapter is connected.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleScan}
            disabled={scanMutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium transition hover:bg-muted disabled:opacity-50"
          >
            <IconBolt size={16} />
            {scanMutation.isPending ? "Scanning..." : "Scan stored candles"}
          </button>

          <button
            type="button"
            onClick={handleSeed}
            disabled={seedMutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
          >
            <IconDatabaseImport size={16} />
            {seedMutation.isPending
              ? "Syncing registry..."
              : "Sync core NSE/BSE registry"}
          </button>
        </div>
      </div>

      <section className="panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <IconSearch
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search symbol, company, or sector (e.g. RELIANCE, IT)..."
              className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={exchange}
              onChange={(e) => setExchange(e.target.value as typeof exchange)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="ALL">All Exchanges</option>
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>

            <select
              value={segment}
              onChange={(e) => setSegment(e.target.value as typeof segment)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="ALL">All Segments</option>
              <option value="EQ">Cash Equity (EQ)</option>
              <option value="IDX">Indices (IDX)</option>
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : !data?.items?.length ? (
          <div className="signal-empty">
            <span>
              <IconRadar size={23} />
            </span>
            <div>
              <strong>No instruments in registry yet</strong>
              <p>
                Click &ldquo;Sync core NSE/BSE registry&rdquo; above to load
                verified NIFTY 50, SENSEX, and liquid cash-equity metadata.
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                  <th className="py-2.5 pr-4">Symbol</th>
                  <th className="py-2.5 pr-4">Exchange</th>
                  <th className="py-2.5 pr-4">Company / Index</th>
                  <th className="py-2.5 pr-4">Sector</th>
                  <th className="py-2.5 pr-4">Tick / Lot</th>
                  <th className="py-2.5">Price Feed</th>
                </tr>
              </thead>
              <tbody>
                {(data.items as InstrumentRow[]).map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-border/60 last:border-none"
                  >
                    <td className="py-2.5 pr-4 font-semibold">
                      <Link
                        to={`/stock-details?instrumentId=${item.id}`}
                        className="text-primary hover:underline"
                      >
                        {item.symbol}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium">
                        {item.exchange} · {item.segment}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4">{item.name}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">
                      {item.sector}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      ₹{item.tickSize} / {item.lotSize}
                    </td>
                    <td className="py-2.5 text-xs text-muted-foreground">
                      Unavailable (feed not connected)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="disclaimer">
          <IconShieldCheck size={15} /> Data status: {data?.dataStatus ?? "UNAVAILABLE"} —
          Tradezzz never displays fabricated stock prices or synthetic signals.
        </div>
      </section>
    </div>
  );
}
