CREATE TABLE "backtests" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"instrument_id" text NOT NULL,
	"symbol" text NOT NULL,
	"exchange" text DEFAULT 'NSE' NOT NULL,
	"strategy_name" text NOT NULL,
	"timeframe" text DEFAULT '1d' NOT NULL,
	"initial_capital_inr" double precision NOT NULL,
	"final_capital_inr" double precision NOT NULL,
	"total_return_pct" double precision NOT NULL,
	"cagr_pct" double precision NOT NULL,
	"win_rate_pct" double precision NOT NULL,
	"profit_factor" double precision NOT NULL,
	"avg_pnl_inr" double precision NOT NULL,
	"max_drawdown_pct" double precision NOT NULL,
	"sharpe_ratio" double precision NOT NULL,
	"sortino_ratio" double precision NOT NULL,
	"total_trades" integer DEFAULT 0 NOT NULL,
	"total_charges_inr" double precision DEFAULT 0 NOT NULL,
	"oos_return_pct" double precision DEFAULT 0 NOT NULL,
	"monte_carlo_p95_dd_pct" double precision DEFAULT 0 NOT NULL,
	"data_status" text DEFAULT 'HISTORICAL' NOT NULL,
	"report_json" text DEFAULT '{}' NOT NULL,
	"created_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "backtests_owner_created_idx" ON "backtests" USING btree ("owner_email","created_at");