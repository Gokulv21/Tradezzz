import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconArrowRight,
  IconChartLine,
  IconClock,
  IconSend,
  IconShieldCheck,
  IconSparkles,
  IconWallet,
} from "@tabler/icons-react";

interface TraderPortfolio {
  accountExists: boolean;
  startingCapitalInr: number;
  cashBalanceInr: number;
  holdingsValueInr: number;
  totalEquityInr: number;
  realizedPnlInr: number;
  unrealizedPnlInr: number;
  totalChargesInr: number;
  totalReturnPct: number;
  positions: Array<{
    symbol: string;
    qty: number;
    avgEntryPrice: number;
    markPrice: number;
    dataStatus: string;
    unrealizedPnlInr: number;
  }>;
}

interface TraderTrade {
  symbol: string;
  side: "BUY" | "SELL";
  qty: number;
  fillPrice: number;
  orderValueInr: number;
  chargesInr: number;
  realizedPnlInr: number;
  cashDeltaInr: number;
  cashBalanceInr: number;
}

interface TraderAnalysis {
  symbol: string;
  name: string;
  exchange: string;
  currentPrice: number;
  dataStatus: string;
  dataTimestamp: string;
  decision: string;
  marketRegime: string;
  strategyName: string;
  entryMin: number;
  entryMax: number;
  stopLoss: number;
  target1: number;
  target2: number;
  suggestedQty: number;
  riskRewardRatio: number;
  indicators: Record<string, number>;
  support: number;
  resistance: number;
  reasons: string[];
  riskWarnings: string[];
  candles: Array<{ t: string; c: number }>;
}

interface TraderChatResult {
  reply: string;
  intent: string;
  symbol?: string | undefined;
  trade?: TraderTrade | undefined;
  analysis?: TraderAnalysis | undefined;
  portfolio: TraderPortfolio;
  suggestions: string[];
}

type ChatMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; text: string; result?: TraderChatResult };

const STORAGE_KEY = "tradezzz.aiChat.v1";

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "Hi! I am your Tradezzz AI trader.\nAsk me to analyze any NSE stock, buy or sell in your paper account, or show your portfolio. Every sell credits cash to your paper balance.",
};

const STARTER_PROMPTS = [
  "Analyze RELIANCE",
  "Buy 5 RELIANCE",
  "What should I buy today?",
  "Show my portfolio",
  "Teach me risk management",
];

function inr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function Sparkline({ points }: { points: Array<{ t: string; c: number }> }) {
  const width = 280;
  const height = 72;
  const path = useMemo(() => {
    if (points.length < 2) return null;
    const values = points.map((p) => p.c);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    return values
      .map((v, i) => {
        const x = (i / (values.length - 1)) * (width - 8) + 4;
        const y = height - 6 - ((v - min) / range) * (height - 14);
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  }, [points]);

  if (!path) return null;
  const first = points[0]!.c;
  const last = points[points.length - 1]!.c;
  const rising = last >= first;

  return (
    <div className="ai-sparkline">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Price history chart: ${points.length} days`}
      >
        <path
          d={path}
          fill="none"
          stroke={rising ? "#16a34a" : "#e11d48"}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <div className="ai-sparkline-foot">
        <span>{points[0]!.t}</span>
        <span>
          {rising ? "+" : ""}
          {(((last - first) / first) * 100).toFixed(2)}% over{" "}
          {points.length} days
        </span>
        <span>{points[points.length - 1]!.t}</span>
      </div>
    </div>
  );
}

function TradeCard({ trade }: { trade: TraderTrade }) {
  const isSell = trade.side === "SELL";
  return (
    <div className={`ai-card ai-trade-card ${isSell ? "sell" : "buy"}`}>
      <div className="ai-card-head">
        <span className={`ai-side-badge ${isSell ? "sell" : "buy"}`}>
          {trade.side}
        </span>
        <strong>
          {trade.qty} {trade.symbol} @ {inr(trade.fillPrice)}
        </strong>
      </div>
      <div className="ai-card-grid">
        <span>Order value</span>
        <strong>{inr(trade.orderValueInr)}</strong>
        <span>Charges</span>
        <strong>{inr(trade.chargesInr)}</strong>
        <span>{isSell ? "Cash credited" : "Cash debited"}</span>
        <strong className={isSell ? "val-pos" : "val-neg"}>
          {inr(Math.abs(trade.cashDeltaInr))}
        </strong>
        {isSell && (
          <>
            <span>Realized P&amp;L</span>
            <strong
              className={
                trade.realizedPnlInr >= 0 ? "val-pos" : "val-neg"
              }
            >
              {trade.realizedPnlInr >= 0 ? "+" : ""}
              {inr(trade.realizedPnlInr)}
            </strong>
          </>
        )}
        <span>Cash balance</span>
        <strong>{inr(trade.cashBalanceInr)}</strong>
      </div>
    </div>
  );
}

function AnalysisCard({ analysis }: { analysis: TraderAnalysis }) {
  const i = analysis.indicators;
  const decision = analysis.decision;
  return (
    <div className="ai-card ai-analysis-card">
      <div className="ai-card-head">
        <span
          className={`ai-decision-badge ${decision.toLowerCase()}`}
        >
          {decision}
        </span>
        <strong>
          {analysis.symbol} · {inr(analysis.currentPrice)}
        </strong>
        <span className="ai-card-meta">
          {analysis.dataStatus} · {analysis.dataTimestamp.slice(0, 10)}
        </span>
      </div>
      <Link
        to={`/charts?symbol=${encodeURIComponent(analysis.symbol)}`}
        className="ai-open-chart"
      >
        Open full chart <IconArrowRight size={13} />
      </Link>
      <Sparkline points={analysis.candles} />
      {i.rsi14 !== undefined && (
        <div className="ai-indicators">
          <span>RSI {i.rsi14}</span>
          <span>ADX {i.adx14}</span>
          <span>EMA20 {i.ema20}</span>
          <span>EMA50 {i.ema50}</span>
          <span>ATR {i.atr14}</span>
          <span>Vol {i.relativeVolume}x</span>
        </div>
      )}
      <div className="ai-card-grid">
        <span>Support</span>
        <strong>{inr(analysis.support)}</strong>
        <span>Resistance</span>
        <strong>{inr(analysis.resistance)}</strong>
        {decision === "BUY" && (
          <>
            <span>Entry zone</span>
            <strong>
              {inr(analysis.entryMin)} – {inr(analysis.entryMax)}
            </strong>
            <span>Stop-loss / Target</span>
            <strong>
              {inr(analysis.stopLoss)} / {inr(analysis.target1)}
            </strong>
          </>
        )}
      </div>
    </div>
  );
}

export default function AiTraderChatView() {
  const { data: marketStatus } = useActionQuery("get-market-status", {});
  const { data: portfolioData } = useActionQuery("get-paper-portfolio", {});
  const chatMutation = useActionMutation("ai-trader-chat");

  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [loadedHist, setLoadedHist] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // ignore bad local history
    }
    setLoadedHist(true);
  }, []);

  useEffect(() => {
    if (!loadedHist) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(messages.slice(-40)),
      );
    } catch {
      // storage may be full or blocked
    }
  }, [messages, loadedHist]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, chatMutation.isPending]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || chatMutation.isPending) return;
    setInput("");
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text,
    };
    setMessages((prev) => [...prev, userMessage]);

    chatMutation.mutate(
      { message: text },
      {
        onSuccess: (res: TraderChatResult) => {
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: "assistant",
              text: res.reply,
              result: res,
            },
          ]);
        },
        onError: (err) => {
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: "assistant",
              text: `Something went wrong: ${err instanceof Error ? err.message : "request failed"}. Please try again.`,
            },
          ]);
        },
      },
    );
  };

  const clearChat = () => {
    setMessages([WELCOME]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const account = (portfolioData as
    | {
        account?: { cashBalanceInr: number } | null;
        positions?: Array<{
          symbol: string;
          qty: number;
          avgEntryPrice: number;
          markPrice: number;
          unrealizedPnlInr: number;
        }>;
        unrealizedPnlInr?: number;
        totalEquityInr?: number;
      }
    | undefined) ?? {};
  const cash = account.account?.cashBalanceInr ?? 0;
  const equity = account.totalEquityInr ?? 0;
  const positions = account.positions ?? [];
  const unrealized = account.unrealizedPnlInr ?? 0;

  const lastAssistant = [...messages]
    .reverse()
    .find((m): m is Extract<ChatMessage, { role: "assistant" }> =>
      m.role === "assistant" && Boolean(m.result),
    );
  const suggestions = lastAssistant?.result?.suggestions ?? STARTER_PROMPTS;

  const sessionLabel = marketStatus?.sessionLabel ?? "Checking market...";
  const istTime = marketStatus?.istTime ? `${marketStatus.istTime} IST` : "";

  return (
    <div className="ai-trader-page">
      <div className="welcome-row ai-head">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> AI TRADING CHAT
          </div>
          <h1>
            Ask. Analyze. Trade<span className="heading-dot">.</span>
          </h1>
          <p>
            Type what you want. I analyze NSE stocks with real market data and
            place paper buys and sells for you.
          </p>
        </div>
        <div className="market-badge">
          <IconClock size={16} />
          <span>
            {sessionLabel}
            {istTime ? ` · ${istTime}` : ""}
          </span>
        </div>
      </div>

      <div className="ai-trader-grid">
        <section className="panel ai-chat-panel">
          <div className="ai-chat-top">
            <div className="ai-chat-title">
              <span className="ai-avatar">
                <IconSparkles size={17} />
              </span>
              <div>
                <strong>Tradezzz AI</strong>
                <small>Yahoo Finance NSE data · paper trading</small>
              </div>
            </div>
            <button
              type="button"
              onClick={clearChat}
              className="ai-clear"
              disabled={chatMutation.isPending}
            >
              New chat
            </button>
          </div>

          <div className="ai-messages" ref={listRef}>
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="ai-row user">
                  <div className="ai-bubble user">{m.text}</div>
                </div>
              ) : (
                <div key={m.id} className="ai-row assistant">
                  <span className="ai-avatar small">
                    <IconSparkles size={14} />
                  </span>
                  <div className="ai-assistant-body">
                    <div className="ai-bubble assistant">{m.text}</div>
                    {m.result?.trade && (
                      <TradeCard trade={m.result.trade} />
                    )}
                    {m.result?.analysis && (
                      <AnalysisCard analysis={m.result.analysis} />
                    )}
                  </div>
                </div>
              ),
            )}
            {chatMutation.isPending && (
              <div className="ai-row assistant">
                <span className="ai-avatar small">
                  <IconSparkles size={14} />
                </span>
                <div className="ai-bubble assistant ai-thinking">
                  Checking market data and thinking...
                </div>
              </div>
            )}
          </div>

          <div className="ai-composer-wrap">
            <div className="ai-suggestions">
              {suggestions.slice(0, 4).map((s) => (
                <button
                  key={s}
                  type="button"
                  className="ai-chip"
                  disabled={chatMutation.isPending}
                  onClick={() => send(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <form
              className="ai-composer"
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder='Try "buy 5 RELIANCE" or "analyze TCS"'
                aria-label="Message the AI trader"
                disabled={chatMutation.isPending}
              />
              <button
                type="submit"
                disabled={chatMutation.isPending || !input.trim()}
                aria-label="Send message"
              >
                <IconSend size={16} />
                {chatMutation.isPending ? "Thinking" : "Send"}
              </button>
            </form>
          </div>
        </section>

        <aside className="panel ai-side-panel">
          <div className="ai-side-head">
            <div>
              <div className="eyebrow">PAPER ACCOUNT</div>
              <h2>Your money</h2>
            </div>
            <span className="ai-wallet-icon">
              <IconWallet size={18} />
            </span>
          </div>

          <div className="ai-balance">
            <span>Total equity</span>
            <strong>{inr(equity)}</strong>
            <small>
              Cash {inr(cash)} · Holdings {inr(Math.max(0, equity - cash))}
            </small>
          </div>

          <div className="ai-side-stats">
            <div>
              <span>Unrealized P&amp;L</span>
              <strong className={unrealized >= 0 ? "val-pos" : "val-neg"}>
                {unrealized >= 0 ? "+" : ""}
                {inr(unrealized)}
              </strong>
            </div>
            <div>
              <span>Open positions</span>
              <strong>{positions.length}</strong>
            </div>
          </div>

          <div className="ai-positions">
            <div className="ai-positions-title">
              <IconChartLine size={15} /> Holdings
            </div>
            {positions.length === 0 ? (
              <p className="ai-empty">
                No holdings yet. Ask the chat to buy your first stock.
              </p>
            ) : (
              positions.map((p) => (
                <div key={p.symbol} className="ai-position-row">
                  <div>
                    <strong>{p.symbol}</strong>
                    <small>
                      {p.qty} @ {inr(p.avgEntryPrice)}
                    </small>
                  </div>
                  <div
                    className={
                      p.unrealizedPnlInr >= 0 ? "val-pos" : "val-neg"
                    }
                  >
                    {p.unrealizedPnlInr >= 0 ? "+" : ""}
                    {inr(p.unrealizedPnlInr)}
                  </div>
                </div>
              ))
            )}
          </div>

          <Link to="/paper-trading" className="ai-side-link">
            Full order history <IconArrowRight size={14} />
          </Link>

          <div className="ai-side-note">
            <IconShieldCheck size={14} />
            Paper trading uses virtual money only. Real broker orders are
            disabled by default.
          </div>
        </aside>
      </div>
    </div>
  );
}
