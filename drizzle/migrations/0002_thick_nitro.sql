CREATE TABLE "signals" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"instrument_id" text NOT NULL,
	"symbol" text NOT NULL,
	"exchange" text DEFAULT 'NSE' NOT NULL,
	"decision" text NOT NULL,
	"sell_action_type" text DEFAULT 'NONE' NOT NULL,
	"strategy_name" text NOT NULL,
	"strategy_version" text DEFAULT '1.0.0' NOT NULL,
	"market_regime" text DEFAULT 'SIDEWAYS' NOT NULL,
	"current_price" double precision NOT NULL,
	"entry_min" double precision NOT NULL,
	"entry_max" double precision NOT NULL,
	"stop_loss" double precision NOT NULL,
	"target_1" double precision NOT NULL,
	"target_2" double precision NOT NULL,
	"suggested_qty" integer DEFAULT 0 NOT NULL,
	"risk_reward_ratio" double precision DEFAULT 0 NOT NULL,
	"estimated_charges_inr" double precision DEFAULT 0 NOT NULL,
	"indicators_json" text DEFAULT '{}' NOT NULL,
	"reasons_json" text DEFAULT '[]' NOT NULL,
	"risk_warnings_json" text DEFAULT '[]' NOT NULL,
	"data_status" text DEFAULT 'HISTORICAL' NOT NULL,
	"data_timestamp" text NOT NULL,
	"expires_at" text NOT NULL,
	"created_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "signals_owner_created_idx" ON "signals" USING btree ("owner_email","created_at");--> statement-breakpoint
CREATE INDEX "signals_symbol_idx" ON "signals" USING btree ("symbol","exchange");