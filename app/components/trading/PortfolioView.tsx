import { Link } from "react-router";
import { useActionQuery } from "@agent-native/core/client/hooks";
import { IconBriefcase, IconShieldCheck } from "@tabler/icons-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function PortfolioView() {
  const { data, isLoading } = useActionQuery("get-portfolio-intelligence", {});

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const holdings = (data?.holdings ?? []) as Array<{
    id: string;
    symbol: string;
    exchange: string;
    sector: string;
    qty: number;
    avgPrice: number;
    lastPrice: number;
    unrealizedPnlInr: number;
  }>;
  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> PORTFOLIO INTELLIGENCE
          </div>
          <h1>
            Portfolio &amp; exposure<span className="heading-dot">.</span>
          </h1>
          <p>
            Verified broker holdings, sector concentration, and risk insights.
          </p>
        </div>
        <Link
          to="/broker-connections"
          className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium"
        >
          Manage broker connections
        </Link>
      </div>

      {holdings.length === 0 ? (
        <section className="panel space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <IconBriefcase size={18} className="text-primary" /> No synced
            broker holdings yet
          </div>
          <p className="text-xs text-muted-foreground">
            Connect a supported Indian broker in{" "}
            <Link to="/broker-connections" className="text-primary underline">
              Broker connections
            </Link>{" "}
            to inspect real holdings, sector concentration, and risk alerts.
          </p>
        </section>
      ) : (
        <>
          <div className="metrics-grid">
            <div className="metric-card">
              <div className="metric-top">
                <span>Invested</span>
              </div>
              <div className="metric-value">
                ₹{summary?.totalInvestedInr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-top">
                <span>Current value</span>
              </div>
              <div className="metric-value">
                ₹{summary?.totalCurrentValueInr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-top">
                <span>Unrealized P&amp;L</span>
              </div>
              <div className="metric-value">
                ₹{summary?.totalUnrealizedPnlInr.toLocaleString("en-IN")} (
                {summary?.totalReturnPct}%)
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-top">
                <span>Holdings count</span>
              </div>
              <div className="metric-value">{holdings.length}</div>
            </div>
          </div>

          {summary && summary.insights.length > 0 && (
            <section className="panel space-y-2">
              <h2>Risk &amp; concentration insights</h2>
              {(summary.insights as Array<{ message: string }>).map((ins, i) => (
                <div key={i} className="text-xs text-amber-700">
                  • {ins.message}
                </div>
              ))}
            </section>
          )}
        </>
      )}

      <div className="disclaimer">
        <IconShieldCheck size={15} /> Tradezzz never modifies your portfolio
        without explicit user authorization.
      </div>
    </div>
  );
}
