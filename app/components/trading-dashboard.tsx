import { useState } from "react";
import { Link, useLocation } from "react-router";
import { useActionQuery } from "@agent-native/core/client/hooks";
import AiTraderChatView from "@/components/trading/AiTraderChatView";
import ChartsView from "@/components/trading/ChartsView";
import OnboardingView from "@/components/trading/OnboardingView";
import MarketScannerView from "@/components/trading/MarketScannerView";
import BillingView from "@/components/trading/BillingView";
import AdminView from "@/components/trading/AdminView";
import AutomatedTradingView from "@/components/trading/AutomatedTradingView";
import BacktestingView from "@/components/trading/BacktestingView";
import BrokerConnectionsView from "@/components/trading/BrokerConnectionsView";
import {
  ClerkAuthGate,
  ClerkHeaderAuth,
} from "@/components/trading/ClerkProviderWrapper";
import MentorView from "@/components/trading/MentorView";
import NotificationsView from "@/components/trading/NotificationsView";
import PaperTradingView from "@/components/trading/PaperTradingView";
import PortfolioView from "@/components/trading/PortfolioView";
import StockDetailsView from "@/components/trading/StockDetailsView";
import TradingSignalsView from "@/components/trading/TradingSignalsView";
import {
  IconActivity,
  IconArrowRight,
  IconBell,
  IconBolt,
  IconBriefcase,
  IconChartBar,
  IconChartCandle,
  IconChevronRight,
  IconClock,
  IconDatabaseOff,
  IconFlask,
  IconGridDots,
  IconLayoutDashboard,
  IconLock,
  IconMenu2,
  IconPlugConnected,
  IconRadar,
  IconReceipt,
  IconSettings,
  IconShieldCheck,
  IconSparkles,
  IconWallet,
  IconX,
} from "@tabler/icons-react";

const primaryGroups = [
  {
    label: "TRADE",
    items: [
      { name: "AI Trader", path: "/", icon: IconSparkles },
      { name: "Charts & watchlist", path: "/charts", icon: IconChartCandle },
      { name: "Portfolio & orders", path: "/paper-trading", icon: IconWallet },
    ],
  },
  {
    label: "ACCOUNT",
    items: [
      {
        name: "Risk & settings",
        path: "/account-settings",
        icon: IconSettings,
      },
      { name: "Billing & plan", path: "/billing", icon: IconReceipt },
    ],
  },
];

const moreGroups = [
  {
    label: "MORE TOOLS",
    items: [
      { name: "Overview", path: "/overview", icon: IconLayoutDashboard },
      { name: "Market scanner", path: "/market-scanner", icon: IconRadar },
      { name: "Trading signals", path: "/trading-signals", icon: IconBolt },
      { name: "Backtesting", path: "/backtesting", icon: IconFlask },
      { name: "AI Mentor", path: "/mentor", icon: IconSparkles },
      {
        name: "Broker connections",
        path: "/broker-connections",
        icon: IconPlugConnected,
      },
      {
        name: "Automated trading",
        path: "/automated-trading",
        icon: IconActivity,
      },
      { name: "Notifications", path: "/notifications", icon: IconBell },
      { name: "Admin & audit", path: "/admin", icon: IconShieldCheck },
    ],
  },
];

const pageTitles: Record<string, string> = {
  "/": "AI Trader",
  "/charts": "Charts & watchlist",
  "/overview": "Overview",
  "/market-scanner": "Market scanner",
  "/stock-details": "Stock details",
  "/trading-signals": "Trading signals",
  "/backtesting": "Backtesting",
  "/paper-trading": "Paper trading",
  "/portfolio": "Portfolio",
  "/broker-connections": "Broker connections",
  "/automated-trading": "Automated trading",
  "/mentor": "AI Mentor",
  "/notifications": "Notifications",
  "/account-settings": "Onboarding & risk",
  "/risk-management": "Onboarding & risk",
  "/billing": "Billing & plan",
  "/admin": "Admin & audit",
};

function Sidebar({ close }: { close: () => void }) {
  return (
    <aside className="sidebar">
      <Link to="/" className="brand" onClick={close}>
        <span className="brand-mark">
          <IconChartCandle size={21} stroke={2.2} />
        </span>
        <span>
          tradezzz<span className="brand-dot">.</span>
          <small>TRADE INTELLIGENCE</small>
        </span>
      </Link>
      <nav className="side-nav">
        {primaryGroups.map((group) => (
          <div className="nav-group" key={group.label}>
            <div className="nav-label">{group.label}</div>
            {group.items.map((item) => (
              <NavItem key={item.path} {...item} close={close} />
            ))}
          </div>
        ))}
        <details className="nav-more">
          <summary>More tools</summary>
          {moreGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              {group.items.map((item) => (
                <NavItem key={item.path} {...item} close={close} />
              ))}
            </div>
          ))}
        </details>
      </nav>
      <div className="sidebar-bottom">
        <div>
          <strong>Paper trading</strong>
          <span>Virtual money · your own Risk Engine limits</span>
        </div>
      </div>
    </aside>
  );
}

function NavItem({
  name,
  path,
  icon: Icon,
  close,
}: {
  name: string;
  path: string;
  icon: typeof IconActivity;
  close: () => void;
}) {
  const { pathname } = useLocation();
  return (
    <Link
      to={path}
      onClick={close}
      className={`nav-item ${pathname === path ? "active" : ""}`}
    >
      <Icon size={18} stroke={1.7} />
      <span>{name}</span>
    </Link>
  );
}

function SectionHead({
  eyebrow,
  title,
  link,
  to,
}: {
  eyebrow?: string;
  title: string;
  link?: string;
  to?: string;
}) {
  return (
    <div className="section-head">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
      </div>
      {link && to && (
        <Link to={to} className="text-link">
          {link}
          <IconArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}

function Dashboard() {
  const { data: marketStatus } = useActionQuery("get-market-status", {});
  const { data: onboarding } = useActionQuery("get-onboarding-profile", {});
  const { data: signalsData } = useActionQuery("list-signals", { limit: 5 });

  const sessionLabel = marketStatus?.sessionLabel ?? "Checking IST session...";
  const istTime = marketStatus?.istTime
    ? ` · ${marketStatus.istTime} IST`
    : "";
  const isCompleted = Boolean(onboarding?.profile?.onboardingCompleted);
  const capital = onboarding?.profile?.capitalAllocatedInr;
  const maxDailyLoss = onboarding?.profile?.maxDailyLossInr;
  const signals = (signalsData?.items ?? []) as Array<{
    id: string;
    symbol: string;
    decision: string;
    entryMin: number;
    entryMax: number;
    riskRewardRatio: number;
    dataStatus: string;
  }>;

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> YOUR TRADING WORKSPACE
          </div>
          <h1>
            Clarity for your next move<span className="heading-dot">.</span>
          </h1>
          <p>
            Indian market session, risk limits, and multi-strategy signals in
            one place.
          </p>
        </div>
        <div className="market-badge">
          <IconClock size={16} />
          <span>
            {sessionLabel}
            {istTime}
          </span>
          <i /> <span>Asia/Kolkata</span>
        </div>
      </div>

      <div className="notice">
        <span className="notice-icon">
          <IconSparkles size={19} />
        </span>
        <div>
          <strong>
            {isCompleted
              ? `Welcome back, ${onboarding?.profile?.fullName}`
              : "Step 1: Complete your onboarding & risk limits"}
          </strong>
          <p>
            {isCompleted
              ? `Mode B (User-Confirmed) · Style: ${onboarding?.profile?.tradingStyle} · Max daily loss: ₹${maxDailyLoss}`
              : "Set your capital, risk per trade, and accept disclosures before analyzing stocks."}
          </p>
        </div>
        <Link
          className="notice-link"
          to={isCompleted ? "/trading-signals" : "/account-settings"}
        >
          {isCompleted ? "Open signals" : "Complete onboarding"}{" "}
          <IconArrowRight size={16} />
        </Link>
      </div>

      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-top">
            <span>Allocated capital</span>
            <IconWallet size={18} />
          </div>
          <div className="metric-value">
            {capital ? `₹${Number(capital).toLocaleString("en-IN")}` : "—"}
          </div>
          <div className="metric-foot">
            {isCompleted ? "Configured in onboarding" : "Set in Onboarding"}
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-top">
            <span>Max daily loss</span>
            <IconChartBar size={18} />
          </div>
          <div className="metric-value">
            {maxDailyLoss
              ? `₹${Number(maxDailyLoss).toLocaleString("en-IN")}`
              : "—"}
          </div>
          <div className="metric-foot">Independent risk limit</div>
        </div>
        <div className="metric-card">
          <div className="metric-top">
            <span>Execution mode</span>
            <IconShieldCheck size={18} />
          </div>
          <div className="metric-value text-lg">Mode B</div>
          <div className="metric-foot">User-confirmed (safe default)</div>
        </div>
        <div className="metric-card">
          <div className="metric-top">
            <span>Recent signals</span>
            <IconBolt size={18} />
          </div>
          <div className="metric-value">{signals.length}</div>
          <div className="metric-foot">Multi-strategy &amp; risk-checked</div>
        </div>
      </div>

      <div className="content-grid">
        <div className="main-column">
          <section className="panel signals-panel">
            <SectionHead
              eyebrow="RECENT ANALYSIS"
              title="Trading signals"
              link="Open signals"
              to="/trading-signals"
            />
            <div className="table-head">
              <span>INSTRUMENT</span>
              <span>DECISION</span>
              <span>ENTRY RANGE</span>
              <span>RISK / REWARD</span>
              <span>DATA</span>
            </div>
            {signals.length === 0 ? (
              <div className="signal-empty">
                <span>
                  <IconRadar size={23} />
                </span>
                <div>
                  <strong>No signals generated yet</strong>
                  <p>
                    Sync instruments in Market Scanner and run Quant Analysis in
                    Trading Signals.
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {signals.map((s) => (
                  <div
                    key={s.id}
                    className="grid grid-cols-5 items-center gap-2 py-2.5 text-xs"
                  >
                    <strong>{s.symbol}</strong>
                    <span className="font-semibold">{s.decision}</span>
                    <span>
                      {s.entryMin > 0 ? `₹${s.entryMin}–₹${s.entryMax}` : "—"}
                    </span>
                    <span>
                      {s.riskRewardRatio > 0 ? `1:${s.riskRewardRatio}` : "—"}
                    </span>
                    <span className="text-muted-foreground">{s.dataStatus}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="disclaimer">
              <IconShieldCheck size={15} /> Signals are informational, not
              investment advice. Trading involves risk.
            </div>
          </section>
        </div>

        <div className="right-column">
          <section className="panel setup-panel">
            <div className="setup-title">
              <span className="setup-icon">
                <IconSparkles size={19} />
              </span>
              <span className="setup-tag">QUICK START</span>
            </div>
            <h2>3 steps to get started</h2>
            <p>Follow these steps in order.</p>
            <div className="setup-list">
              <Link to="/account-settings">
                <span className="step-num">1</span>
                <span>
                  <strong>Set profile &amp; risk limits</strong>
                  <small>Capital, daily loss, disclosures</small>
                </span>
                <IconChevronRight size={16} />
              </Link>
              <Link to="/market-scanner">
                <span className="step-num">2</span>
                <span>
                  <strong>Sync NSE/BSE instruments</strong>
                  <small>Load NIFTY 50 &amp; benchmarks</small>
                </span>
                <IconChevronRight size={16} />
              </Link>
              <Link to="/trading-signals">
                <span className="step-num">3</span>
                <span>
                  <strong>Run quant analysis</strong>
                  <small>Generate risk-checked decisions</small>
                </span>
                <IconChevronRight size={16} />
              </Link>
            </div>
          </section>

          <section className="panel safety-panel">
            <div className="safety-head">
              <span className="shield-icon">
                <IconShieldCheck size={20} />
              </span>
              <div>
                <h2>Trading controls</h2>
                <p>Safety defaults active</p>
              </div>
            </div>
            <div className="control-row">
              <span>Execution policy</span>
              <strong>Mode B: User-confirmed</strong>
            </div>
            <div className="control-row">
              <span>Automated execution</span>
              <strong className="disabled-state">
                <span /> Disabled
              </strong>
            </div>
          </section>
        </div>
      </div>

      <div className="bottom-note">
        <IconLock size={14} /> Strictly tenant-isolated ·{" "}
        <span>Real broker execution is disabled by default.</span>
      </div>
    </>
  );
}

function ComingSoon({ path }: { path: string }) {
  return (
    <div className="placeholder-page">
      <div className="eyebrow">ROADMAP</div>
      <h1>
        Coming in next phase<span className="heading-dot">.</span>
      </h1>
      <p className="page-description">
        The route <code>{path}</code> is scheduled for Phases 3–7.
      </p>
      <div className="panel placeholder-panel">
        <div className="placeholder-icon">
          <IconDatabaseOff size={28} />
        </div>
        <h2>Not active in Phase 1–2 yet</h2>
        <p>
          Use Overview, Market Scanner, Trading Signals, Onboarding &amp; Risk,
          and Billing &amp; Plan in the sidebar.
        </p>
        <Link to="/" className="back-link">
          Back to overview <IconArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}

function HeaderNotificationsBell() {
  const { data } = useActionQuery("list-notifications", { limit: 10 });
  const unread = data?.unreadCount ?? 0;
  return (
    <Link
      to="/notifications"
      className="header-icon relative"
      aria-label="Notifications"
    >
      <IconBell size={19} />
      {unread > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
          {unread}
        </span>
      )}
    </Link>
  );
}

export default function TradingDashboard() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const title = pageTitles[pathname] || "Workspace";

  return (
    <ClerkAuthGate>
      <div className="app-shell">
        <div className={`sidebar-wrap ${menuOpen ? "open" : ""}`}>
          <Sidebar close={() => setMenuOpen(false)} />
        </div>
        {menuOpen && (
          <button
            className="mobile-overlay"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          />
        )}
        <div className="app-main">
          <header className="topbar">
            <button
              className="mobile-menu"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
            >
              {menuOpen ? <IconX size={21} /> : <IconMenu2 size={21} />}
            </button>
            <div className="breadcrumbs">
              <IconGridDots size={17} />
              <span>Tradezzz</span>
              <IconChevronRight size={14} />
              <strong>{title}</strong>
            </div>
            <div className="header-right">
              <span className="header-india">
                <span className="india-mark">IN</span> India
              </span>
              <HeaderNotificationsBell />
              <ClerkHeaderAuth />
            </div>
          </header>
          <main className="page-content">
            {pathname === "/" ? (
              <AiTraderChatView />
            ) : pathname === "/charts" ? (
              <ChartsView />
            ) : pathname === "/overview" ? (
              <Dashboard />
            ) : pathname === "/market-scanner" ? (
              <MarketScannerView />
            ) : pathname === "/stock-details" ? (
              <StockDetailsView />
            ) : pathname === "/trading-signals" ? (
              <TradingSignalsView />
            ) : pathname === "/backtesting" ? (
              <BacktestingView />
            ) : pathname === "/paper-trading" ? (
              <PaperTradingView />
            ) : pathname === "/portfolio" ? (
              <PortfolioView />
            ) : pathname === "/broker-connections" ? (
              <BrokerConnectionsView />
            ) : pathname === "/automated-trading" ? (
              <AutomatedTradingView />
            ) : pathname === "/mentor" ? (
              <MentorView />
            ) : pathname === "/notifications" ? (
              <NotificationsView />
            ) : pathname === "/billing" ? (
              <BillingView />
            ) : pathname === "/admin" ? (
              <AdminView />
            ) : pathname === "/account-settings" ||
              pathname === "/risk-management" ? (
              <OnboardingView />
            ) : (
              <ComingSoon path={pathname} />
            )}
          </main>
        </div>
      </div>
    </ClerkAuthGate>
  );
}
