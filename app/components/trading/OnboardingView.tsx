import { useEffect, useState } from "react";
import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import { IconCheck, IconShieldCheck, IconUserCheck } from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

const SEGMENTS = [
  { id: "NSE_EQ", label: "NSE Cash Equity" },
  { id: "BSE_EQ", label: "BSE Cash Equity" },
  { id: "NIFTY50", label: "NIFTY 50" },
  { id: "NIFTY_NEXT50", label: "NIFTY Next 50" },
];

export default function OnboardingView() {
  const { data, isLoading } = useActionQuery("get-onboarding-profile", {});
  const saveMutation = useActionMutation("save-onboarding-profile");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [experienceLevel, setExperienceLevel] = useState<
    "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "PROFESSIONAL"
  >("BEGINNER");
  const [tradingStyle, setTradingStyle] = useState<
    "INTRADAY" | "SWING" | "POSITIONAL" | "LONG_TERM"
  >("SWING");
  const [riskTolerance, setRiskTolerance] = useState<
    "CONSERVATIVE" | "MODERATE" | "AGGRESSIVE"
  >("MODERATE");
  const [capitalAllocatedInr, setCapitalAllocatedInr] = useState(100000);
  const [maxDailyLossInr, setMaxDailyLossInr] = useState(2000);
  const [maxRiskPerTradePct, setMaxRiskPerTradePct] = useState(1.0);
  const [maxSimultaneousPositions, setMaxSimultaneousPositions] = useState(5);
  const [preferredSegments, setPreferredSegments] = useState<string[]>([
    "NSE_EQ",
    "NIFTY50",
  ]);
  const [notifInApp, setNotifInApp] = useState(true);
  const [notifEmail, setNotifEmail] = useState(true);
  const [notifTelegram, setNotifTelegram] = useState(false);
  const [notifPush, setNotifPush] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptRiskDisclosure, setAcceptRiskDisclosure] = useState(false);

  useEffect(() => {
    if (!data?.profile) return;
    const p = data.profile;
    setFullName(p.fullName ?? "");
    setPhone(p.phone ?? "");
    setExperienceLevel(
      (p.experienceLevel as typeof experienceLevel) ?? "BEGINNER",
    );
    setTradingStyle((p.tradingStyle as typeof tradingStyle) ?? "SWING");
    setRiskTolerance((p.riskTolerance as typeof riskTolerance) ?? "MODERATE");
    setCapitalAllocatedInr(p.capitalAllocatedInr ?? 100000);
    setMaxDailyLossInr(p.maxDailyLossInr ?? 2000);
    try {
      const segs = JSON.parse(p.preferredSegmentsJson || "[]");
      if (Array.isArray(segs) && segs.length > 0) setPreferredSegments(segs);
    } catch {
      // keep default
    }
    try {
      const prefs = JSON.parse(p.notificationPrefsJson || "{}");
      setNotifInApp(Boolean(prefs.inApp ?? true));
      setNotifEmail(Boolean(prefs.email ?? true));
      setNotifTelegram(Boolean(prefs.telegram ?? false));
      setNotifPush(Boolean(prefs.push ?? false));
    } catch {
      // keep default
    }
    if (data.riskProfile) {
      setMaxRiskPerTradePct(data.riskProfile.maxRiskPerTradePct ?? 1.0);
      setMaxSimultaneousPositions(
        data.riskProfile.maxSimultaneousPositions ?? 5,
      );
    }
    if (p.onboardingCompleted) {
      setAcceptTerms(true);
      setAcceptRiskDisclosure(true);
    }
  }, [data]);

  const toggleSegment = (id: string) => {
    setPreferredSegments((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptTerms || !acceptRiskDisclosure) {
      toast.error("Please accept both Terms and the Indian Market Risk Disclosure.");
      return;
    }
    saveMutation.mutate(
      {
        fullName,
        phone,
        country: "IN",
        timezone: "Asia/Kolkata",
        experienceLevel,
        tradingStyle,
        riskTolerance,
        capitalAllocatedInr: Number(capitalAllocatedInr),
        maxDailyLossInr: Number(maxDailyLossInr),
        maxRiskPerTradePct: Number(maxRiskPerTradePct),
        maxSimultaneousPositions: Number(maxSimultaneousPositions),
        preferredSegments,
        notificationPrefs: {
          inApp: notifInApp,
          email: notifEmail,
          telegram: notifTelegram,
          push: notifPush,
        },
        acceptTerms,
        acceptRiskDisclosure,
      },
      {
        onSuccess: () => {
          toast.success("Onboarding profile and risk limits saved.");
        },
        onError: (err) => {
          toast.error(
            err instanceof Error ? err.message : "Failed to save profile",
          );
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> ONBOARDING & RISK PROFILE
          </div>
          <h1>
            Trading profile &amp; safety limits
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Configure your capital, risk boundaries, and notification preferences
            for Indian markets (Asia/Kolkata).
          </p>
        </div>
        <div className="market-badge">
          <IconShieldCheck size={16} />
          <span>Mode B: User-Confirmed (Default)</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
        <section className="panel lg:col-span-2 space-y-5">
          <div className="section-head">
            <div>
              <div className="eyebrow">TRADER PROFILE</div>
              <h2>Personal &amp; capital configuration</h2>
            </div>
            {data?.profile?.onboardingCompleted && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                <IconCheck size={14} /> Completed
              </span>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Full name</span>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Karthik Subramanian"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Phone (optional)</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Trading experience</span>
              <select
                value={experienceLevel}
                onChange={(e) =>
                  setExperienceLevel(e.target.value as typeof experienceLevel)
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="BEGINNER">Beginner (&lt; 1 year)</option>
                <option value="INTERMEDIATE">Intermediate (1–3 years)</option>
                <option value="ADVANCED">Advanced (3–7 years)</option>
                <option value="PROFESSIONAL">Professional (7+ years)</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Primary trading style</span>
              <select
                value={tradingStyle}
                onChange={(e) =>
                  setTradingStyle(e.target.value as typeof tradingStyle)
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="INTRADAY">Intraday</option>
                <option value="SWING">Swing (days to weeks)</option>
                <option value="POSITIONAL">Positional (weeks to months)</option>
                <option value="LONG_TERM">Long-term investing</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Risk tolerance</span>
              <select
                value={riskTolerance}
                onChange={(e) =>
                  setRiskTolerance(e.target.value as typeof riskTolerance)
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="CONSERVATIVE">Conservative</option>
                <option value="MODERATE">Moderate</option>
                <option value="AGGRESSIVE">Aggressive</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Allocated capital (₹ INR)</span>
              <input
                type="number"
                required
                min={1000}
                step={500}
                value={capitalAllocatedInr}
                onChange={(e) => setCapitalAllocatedInr(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Max daily loss limit (₹ INR)</span>
              <input
                type="number"
                required
                min={100}
                step={100}
                value={maxDailyLossInr}
                onChange={(e) => setMaxDailyLossInr(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Max risk per trade (%)</span>
              <input
                type="number"
                required
                min={0.1}
                max={5}
                step={0.1}
                value={maxRiskPerTradePct}
                onChange={(e) => setMaxRiskPerTradePct(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Max simultaneous positions</span>
              <input
                type="number"
                required
                min={1}
                max={25}
                value={maxSimultaneousPositions}
                onChange={(e) =>
                  setMaxSimultaneousPositions(Number(e.target.value))
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-sm font-medium">
              Preferred Indian market segments (Phase 1: Cash Equity only)
            </span>
            <div className="flex flex-wrap gap-2">
              {SEGMENTS.map((seg) => {
                const active = preferredSegments.includes(seg.id);
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => toggleSegment(seg.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-muted-foreground"
                    }`}
                  >
                    {seg.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <span className="text-sm font-medium">Notification channels</span>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={notifInApp}
                  onChange={(e) => setNotifInApp(e.target.checked)}
                />
                In-app
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={notifEmail}
                  onChange={(e) => setNotifEmail(e.target.checked)}
                />
                Email
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={notifTelegram}
                  onChange={(e) => setNotifTelegram(e.target.checked)}
                />
                Telegram
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={notifPush}
                  onChange={(e) => setNotifPush(e.target.checked)}
                />
                Browser push
              </label>
            </div>
          </div>
        </section>

        <section className="panel space-y-4">
          <div className="safety-head">
            <span className="shield-icon">
              <IconUserCheck size={20} />
            </span>
            <div>
              <h2>Consents &amp; Execution Policy</h2>
              <p>Immutable compliance ledger</p>
            </div>
          </div>

          <div className="control-row">
            <span>Execution mode</span>
            <strong>Mode B: User-Confirmed</strong>
          </div>
          <div className="control-row">
            <span>Automated execution</span>
            <strong className="disabled-state">
              <span /> Disabled by default
            </strong>
          </div>
          <div className="control-row">
            <span>F&amp;O trading</span>
            <strong>Disabled (Phase 1)</strong>
          </div>

          <div className="space-y-3 border-t border-border pt-3 text-xs text-muted-foreground">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I accept the Tradezzz Terms &amp; Conditions and understand that
                broker passwords, PINs, or TOTP secrets are never collected.
              </span>
            </label>

            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={acceptRiskDisclosure}
                onChange={(e) => setAcceptRiskDisclosure(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I acknowledge the Indian equity &amp; algorithmic trading Risk
                Disclosure: signals are informational, carry market risk, and
                never guarantee profits.
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
          >
            {saveMutation.isPending ? "Saving..." : "Save onboarding & limits"}
          </button>
        </section>
      </form>
    </div>
  );
}
