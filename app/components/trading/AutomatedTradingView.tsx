import { useState } from "react";
import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconActivity,
  IconAlertTriangle,
  IconShieldCheck,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

export default function AutomatedTradingView() {
  const { data, isLoading } = useActionQuery("get-execution-controls", {});
  const setModeMutation = useActionMutation("set-execution-mode");
  const killMutation = useActionMutation("toggle-kill-switch");

  const [consentChecked, setConsentChecked] = useState(false);
  const [algoVerified, setAlgoVerified] = useState(false);
  const [staticIpVerified, setStaticIpVerified] = useState(false);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const mode = data?.executionMode ?? "USER_CONFIRMED";
  const killActive = Boolean(data?.killSwitchActive);
  const orders = (data?.orders ?? []) as Array<{
    id: string;
    symbol: string;
    side: string;
    qty: number;
    orderPrice: number;
    executionMode: string;
    status: string;
    createdAt: string;
  }>;

  const handleToggleKillSwitch = () => {
    killMutation.mutate(
      { active: !killActive },
      {
        onSuccess: (res: { killSwitchActive?: boolean }) => {
          toast.success(
            res.killSwitchActive
              ? "EMERGENCY KILL SWITCH ENGAGED — all execution paused."
              : "Kill switch released (Mode B remains active).",
          );
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Action failed");
        },
      },
    );
  };

  const handleSwitchMode = (targetMode: "USER_CONFIRMED" | "AUTOMATED") => {
    setModeMutation.mutate(
      {
        targetMode,
        explicitConsent: consentChecked,
        algoEmpanelmentVerified: algoVerified,
        staticIpVerified,
      },
      {
        onSuccess: (res: { executionMode?: string }) => {
          toast.success(`Execution mode updated to ${res.executionMode}.`);
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Mode switch blocked");
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> EXECUTION &amp; SAFETY CONTROLS
          </div>
          <h1>
            Automated trading<span className="heading-dot">.</span>
          </h1>
          <p>
            Manage Mode B (User-Confirmed) vs Mode C (Automated) execution,
            compliance gates, and the emergency kill switch.
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleKillSwitch}
          disabled={killMutation.isPending}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            killActive
              ? "bg-amber-600 text-white"
              : "bg-rose-600 text-white hover:bg-rose-700"
          }`}
        >
          <IconAlertTriangle size={16} />
          {killActive ? "Release Kill Switch" : "Emergency Kill Switch"}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel space-y-4">
          <div className="safety-head">
            <span className="shield-icon">
              <IconActivity size={20} />
            </span>
            <div>
              <h2>Execution Mode Policy</h2>
              <p>
                Active mode:{" "}
                <strong>
                  {mode === "AUTOMATED"
                    ? "Mode C — Automated Execution"
                    : "Mode B — User-Confirmed (Default)"}
                </strong>
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs text-muted-foreground">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I explicitly consent to Mode C Automated Execution within my
                independent Risk Engine limits.
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={algoVerified}
                onChange={(e) => setAlgoVerified(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                SEBI / Exchange algo-provider empanelment &amp; strategy approval
                confirmed.
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={staticIpVerified}
                onChange={(e) => setStaticIpVerified(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Broker API static IP whitelisting and order-placement permission
                verified.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              disabled={setModeMutation.isPending || mode === "USER_CONFIRMED"}
              onClick={() => handleSwitchMode("USER_CONFIRMED")}
              className="rounded-lg border border-border px-3 py-2 text-xs font-medium disabled:opacity-50"
            >
              Switch to Mode B (Safe Default)
            </button>
            <button
              type="button"
              disabled={setModeMutation.isPending || mode === "AUTOMATED"}
              onClick={() => handleSwitchMode("AUTOMATED")}
              className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground disabled:opacity-50"
            >
              Enable Mode C (Automated)
            </button>
          </div>
        </section>

        <section className="panel space-y-3">
          <h2>Execution Order Audit History ({orders.length})</h2>
          {orders.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No real broker orders submitted. All Mode B and Mode C order
              attempts are logged here with idempotency keys.
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {orders.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                >
                  <div>
                    <strong>
                      {o.side} {o.qty} {o.symbol}
                    </strong>{" "}
                    @ ₹{o.orderPrice}
                    <div className="text-muted-foreground">
                      Mode: {o.executionMode}
                    </div>
                  </div>
                  <span className="rounded bg-muted px-2 py-0.5 font-medium">
                    {o.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="disclaimer">
        <IconShieldCheck size={15} /> Mode C is disabled by default and cannot
        be enabled without broker order permissions, static IP, and regulatory
        approvals.
      </div>
    </div>
  );
}
