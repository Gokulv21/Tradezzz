import { useState } from "react";
import { useActionMutation } from "@agent-native/core/client/hooks";
import {
  IconSend,
  IconShieldCheck,
  IconSparkles,
} from "@tabler/icons-react";
import { toast } from "sonner";

interface MentorAnswer {
  headline: string;
  answer: string;
  keyFacts: string[];
  riskReminder: string;
}

const QUICK_PROMPTS = [
  "Explain my latest signal",
  "Why was a trade rejected (NO_TRADE)?",
  "Review my risk limits & position sizing",
  "Explain my latest backtest result",
];

export default function MentorView() {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<
    Array<{ q: string; res: MentorAnswer }>
  >([]);
  const askMutation = useActionMutation("ask-mentor");

  const submitQuestion = (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    askMutation.mutate(
      { question: trimmed },
      {
        onSuccess: (res: MentorAnswer) => {
          setHistory((prev) => [{ q: trimmed, res }, ...prev]);
          setQuestion("");
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Mentor failed");
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> PERSONAL TRADING MENTOR
          </div>
          <h1>
            AI Mentor<span className="heading-dot">.</span>
          </h1>
          <p>
            Explains signals, rejections, backtests, and risk limits using only
            your verified database records.
          </p>
        </div>
      </div>

      <section className="panel mentor-panel space-y-4">
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => submitQuestion(p)}
              disabled={askMutation.isPending}
              className="mentor-prompt"
            >
              {p}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="mentor-composer"
        >
          <input
            type="text"
            value={question}
            aria-label="Ask your trading mentor a question"
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about your latest signal, risk limits, or backtest..."
            className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={askMutation.isPending || !question.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            <IconSend size={15} />
            {askMutation.isPending ? "Thinking..." : "Ask"}
          </button>
        </form>

        <div className="disclaimer">
          <IconShieldCheck size={15} /> Grounded in verified SQL data only. The
          Mentor never invents prices, guarantees profits, or bypasses Risk
          Engine limits.
        </div>
      </section>

      {history.length > 0 && (
        <div className="space-y-4">
          {history.map((item, idx) => (
            <section key={idx} className="panel mentor-answer space-y-3">
              <div className="text-xs font-medium text-muted-foreground">
                You asked: &ldquo;{item.q}&rdquo;
              </div>
              <div className="flex items-center gap-2 text-base font-bold">
                <IconSparkles size={18} className="text-primary" />
                {item.res.headline}
              </div>
              <p className="text-sm leading-relaxed">{item.res.answer}</p>
              {item.res.keyFacts.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
                  {item.res.keyFacts.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              )}
              <div className="border-t border-border pt-2 text-[11px] text-muted-foreground">
                {item.res.riskReminder}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
