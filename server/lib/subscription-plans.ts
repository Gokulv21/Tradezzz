export type PlanCode = "FREE" | "PRO_QUANT" | "ELITE_AUTOMATION";

export interface SubscriptionPlan {
  code: PlanCode;
  name: string;
  monthlyInr: number;
  annualInr: number;
  tagline: string;
  features: string[];
  requiresPaymentGateway: boolean;
  requiresComplianceGate: boolean;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    code: "FREE",
    name: "Free Starter",
    monthlyInr: 0,
    annualInr: 0,
    tagline: "Foundation workspace, IST market status & NSE/BSE registry",
    features: [
      "Asia/Kolkata live market session status",
      "NSE & BSE instrument master registry",
      "Onboarding & independent risk limit profile",
      "1 isolated Paper Trading account (Phase 5)",
    ],
    requiresPaymentGateway: false,
    requiresComplianceGate: false,
  },
  {
    code: "PRO_QUANT",
    name: "Pro Quant",
    monthlyInr: 999,
    annualInr: 9590,
    tagline: "Multi-strategy scanner, backtesting & Mode B signals",
    features: [
      "Everything in Free Starter",
      "Trend, Momentum, Breakout & Mean-Reversion scanner",
      "Walk-forward backtesting with NSE/BSE statutory charges",
      "Mode B (User-Confirmed) signals & Telegram/Email alerts",
    ],
    requiresPaymentGateway: true,
    requiresComplianceGate: true,
  },
  {
    code: "ELITE_AUTOMATION",
    name: "Elite Automation",
    monthlyInr: 2499,
    annualInr: 23990,
    tagline: "Broker portfolio intelligence & Mode C execution (when approved)",
    features: [
      "Everything in Pro Quant",
      "Multi-broker read-only portfolio & concentration analytics",
      "Mode C automated execution (after SEBI/broker/static-IP gates)",
      "Priority quant worker & AI Personal Mentor explanations",
    ],
    requiresPaymentGateway: true,
    requiresComplianceGate: true,
  },
];
