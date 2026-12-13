import { useState } from "react";
import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconCheck,
  IconReceipt,
  IconShieldCheck,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import ClerkAuthPanel from "./ClerkAuthPanel";

interface PlanItem {
  code: "FREE" | "PRO_QUANT" | "ELITE_AUTOMATION";
  name: string;
  monthlyInr: number;
  annualInr: number;
  tagline: string;
  features: string[];
  requiresPaymentGateway: boolean;
  requiresComplianceGate: boolean;
}

interface BillingRecordRow {
  id: string;
  planCode: string;
  amountInr: number;
  currency: string;
  status: string;
  gatewayRef: string;
  createdAt: string;
}

export default function BillingView() {
  const { data, isLoading } = useActionQuery("get-subscription", {});
  const selectPlan = useActionMutation("select-subscription-plan");
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">(
    "MONTHLY",
  );

  const handleSelectPlan = (planCode: PlanItem["code"]) => {
    selectPlan.mutate(
      { planCode, billingCycle },
      {
        onSuccess: (res: { message?: string }) => {
          toast.success(res.message ?? "Plan updated.");
        },
        onError: (err) => {
          toast.error(
            err instanceof Error ? err.message : "Failed to update plan",
          );
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  const plans = (data?.plans ?? []) as PlanItem[];
  const currentPlan = data?.subscription?.planCode ?? "FREE";
  const currentStatus = data?.subscription?.status ?? "ACTIVE";
  const history = (data?.history ?? []) as BillingRecordRow[];

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> CLERK AUTH &amp; SUBSCRIPTIONS
          </div>
          <h1>
            Subscription &amp; billing
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Clerk cloud authentication and transparent INR subscription tiers
            with SEBI compliance gating.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-border bg-background p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setBillingCycle("MONTHLY")}
            className={`rounded-md px-3 py-1.5 transition ${
              billingCycle === "MONTHLY"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("ANNUAL")}
            className={`rounded-md px-3 py-1.5 transition ${
              billingCycle === "ANNUAL"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground"
            }`}
          >
            Annual (Save 20%)
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {plans.map((plan) => {
          const price =
            billingCycle === "ANNUAL" ? plan.annualInr : plan.monthlyInr;
          const isCurrent = currentPlan === plan.code;
          return (
            <section
              key={plan.code}
              className={`panel flex flex-col justify-between space-y-5 ${
                isCurrent ? "border-primary ring-1 ring-primary/30" : ""
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {plan.code}
                  </span>
                  {isCurrent && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      {currentStatus}
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-lg font-semibold">{plan.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    {plan.tagline}
                  </p>
                </div>

                <div className="text-2xl font-bold">
                  ₹{price.toLocaleString("en-IN")}
                  <span className="text-xs font-normal text-muted-foreground">
                    /{billingCycle === "ANNUAL" ? "year" : "month"}
                  </span>
                </div>

                <ul className="space-y-2 border-t border-border pt-3 text-xs">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <IconCheck
                        size={14}
                        className="mt-0.5 shrink-0 text-emerald-600"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={selectPlan.isPending}
                onClick={() => handleSelectPlan(plan.code)}
                className={`w-full rounded-lg px-4 py-2 text-sm font-medium transition ${
                  isCurrent
                    ? "border border-border bg-muted text-foreground"
                    : "bg-primary text-primary-foreground hover:opacity-90"
                }`}
              >
                {plan.requiresPaymentGateway
                  ? "Select plan (Razorpay / Stripe required)"
                  : isCurrent
                    ? "Active Free Plan"
                    : "Activate Free Plan"}
              </button>
            </section>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ClerkAuthPanel />

        <section className="panel space-y-4">
          <div className="safety-head">
            <span className="shield-icon">
              <IconReceipt size={20} />
            </span>
            <div>
              <h2>Billing &amp; Plan History</h2>
              <p>Immutable subscription events</p>
            </div>
          </div>

          {!history.length ? (
            <p className="text-sm text-muted-foreground">
              No billing events recorded yet. Select a plan above to initialize
              your subscription ledger.
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {history.map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                >
                  <div>
                    <div className="font-semibold">{row.planCode}</div>
                    <div className="text-muted-foreground">{row.gatewayRef}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">
                      ₹{row.amountInr.toLocaleString("en-IN")}
                    </div>
                    <div className="text-muted-foreground">{row.status}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="disclaimer">
            <IconShieldCheck size={15} /> Paid advisory &amp; automated
            execution tiers require SEBI compliance verification and Razorpay /
            Stripe webhook integration before charging external customers.
          </div>
        </section>
      </div>
    </div>
  );
}
