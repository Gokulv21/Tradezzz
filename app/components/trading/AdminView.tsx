import { useActionQuery } from "@agent-native/core/client/hooks";
import {
  IconCheck,
  IconDownload,
  IconShieldCheck,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminView() {
  const { data, isLoading } = useActionQuery("get-admin-overview", {
    limit: 30,
  });
  const { data: exportData } = useActionQuery("export-user-data", {});

  const handleDownloadExport = () => {
    if (!exportData) {
      toast.error("Export data is still loading.");
      return;
    }
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tradezzz-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Account data exported as JSON.");
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const logs = (data?.auditLogs ?? []) as Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    metadataJson: string;
    createdAt: string;
  }>;

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> OPERATIONS, AUDIT &amp; COMPLIANCE
          </div>
          <h1>
            Admin &amp; audit<span className="heading-dot">.</span>
          </h1>
          <p>
            System health monitoring, immutable audit trail, and DPDP data
            portability export.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
        >
          <IconDownload size={15} /> Export my data (JSON)
        </button>
      </div>

      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-top">
            <span>Database status</span>
          </div>
          <div className="metric-value text-lg">
            {data?.dbHealthy ? "Healthy" : "Degraded"}
          </div>
          <div className="metric-foot">PostgreSQL / Drizzle ORM</div>
        </div>
        <div className="metric-card">
          <div className="metric-top">
            <span>Market clock</span>
          </div>
          <div className="metric-value text-lg">{data?.istTime ?? "—"}</div>
          <div className="metric-foot">{data?.marketTimezone}</div>
        </div>
        <div className="metric-card">
          <div className="metric-top">
            <span>Session state</span>
          </div>
          <div className="metric-value text-lg">
            {data?.marketSession ?? "—"}
          </div>
          <div className="metric-foot">NSE / BSE deterministic</div>
        </div>
        <div className="metric-card">
          <div className="metric-top">
            <span>Audit events</span>
          </div>
          <div className="metric-value">{logs.length}</div>
          <div className="metric-foot">Immutable tenant ledger</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel space-y-3">
          <h2>Launch &amp; SEBI Compliance Gates</h2>
          <ul className="space-y-2 text-xs">
            <li className="flex items-center gap-2">
              <IconCheck size={14} className="text-emerald-600" />
              Strict tenant isolation (owner_email + org_id)
            </li>
            <li className="flex items-center gap-2">
              <IconCheck size={14} className="text-emerald-600" />
              Mode B (User-Confirmed) default &amp; Emergency Kill Switch
            </li>
            <li className="flex items-center gap-2">
              <IconCheck size={14} className="text-emerald-600" />
              Immutable consent, signal, backtest &amp; order audit logs
            </li>
            <li className="flex items-center gap-2">
              <IconCheck size={14} className="text-emerald-600" />
              DPDP user data export enabled
            </li>
          </ul>
          <div className="disclaimer">
            <IconShieldCheck size={15} /> Complete SEBI IA/RA legal review and
            Razorpay/Stripe webhook setup before charging external paid users.
          </div>
        </section>

        <section className="panel space-y-3">
          <h2>Immutable Audit Log ({logs.length})</h2>
          {logs.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No audit events recorded yet.
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="rounded-lg border border-border px-3 py-2"
                >
                  <div className="flex items-center justify-between">
                    <strong>{l.action}</strong>
                    <span className="text-[11px] text-muted-foreground">
                      {l.createdAt.slice(0, 19).replace("T", " ")}
                    </span>
                  </div>
                  <div className="text-muted-foreground">
                    {l.entityType}: {l.entityId}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
