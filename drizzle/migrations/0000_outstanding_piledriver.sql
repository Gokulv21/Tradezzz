CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"metadata_json" text DEFAULT '{}' NOT NULL,
	"created_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "historical_candles" (
	"id" text PRIMARY KEY NOT NULL,
	"instrument_id" text NOT NULL,
	"timeframe" text DEFAULT '1d' NOT NULL,
	"timestamp_utc" text NOT NULL,
	"open" double precision NOT NULL,
	"high" double precision NOT NULL,
	"low" double precision NOT NULL,
	"close" double precision NOT NULL,
	"volume" integer DEFAULT 0 NOT NULL,
	"data_status" text DEFAULT 'HISTORICAL' NOT NULL,
	"source" text NOT NULL,
	"fetched_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instruments" (
	"id" text PRIMARY KEY NOT NULL,
	"symbol" text NOT NULL,
	"exchange" text DEFAULT 'NSE' NOT NULL,
	"isin" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"segment" text DEFAULT 'EQ' NOT NULL,
	"sector" text DEFAULT 'General' NOT NULL,
	"index_membership" text DEFAULT '' NOT NULL,
	"tick_size" double precision DEFAULT 0.05 NOT NULL,
	"lot_size" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"data_source" text DEFAULT 'NSE_MASTER_REGISTRY' NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"max_risk_per_trade_pct" double precision DEFAULT 1 NOT NULL,
	"max_daily_loss_inr" double precision DEFAULT 2000 NOT NULL,
	"max_portfolio_drawdown_pct" double precision DEFAULT 10 NOT NULL,
	"max_capital_allocation_pct" double precision DEFAULT 80 NOT NULL,
	"max_position_size_pct" double precision DEFAULT 15 NOT NULL,
	"max_simultaneous_positions" integer DEFAULT 5 NOT NULL,
	"max_sector_exposure_pct" double precision DEFAULT 30 NOT NULL,
	"max_order_value_inr" double precision DEFAULT 50000 NOT NULL,
	"max_order_frequency_per_day" integer DEFAULT 10 NOT NULL,
	"kill_switch_active" boolean DEFAULT false NOT NULL,
	"daily_lock_active" boolean DEFAULT false NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_consents" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"consent_type" text NOT NULL,
	"version" text NOT NULL,
	"accepted" boolean DEFAULT true NOT NULL,
	"accepted_at" text DEFAULT now() NOT NULL,
	"context_note" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"full_name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"country" text DEFAULT 'IN' NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"experience_level" text DEFAULT 'BEGINNER' NOT NULL,
	"trading_style" text DEFAULT 'SWING' NOT NULL,
	"risk_tolerance" text DEFAULT 'MODERATE' NOT NULL,
	"capital_allocated_inr" double precision DEFAULT 100000 NOT NULL,
	"max_daily_loss_inr" double precision DEFAULT 2000 NOT NULL,
	"preferred_segments_json" text DEFAULT '["NSE_EQ","NIFTY50"]' NOT NULL,
	"notification_prefs_json" text DEFAULT '{"inApp":true,"email":true,"telegram":false,"push":false}' NOT NULL,
	"execution_mode" text DEFAULT 'USER_CONFIRMED' NOT NULL,
	"onboarding_completed" boolean DEFAULT false NOT NULL,
	"created_at" text DEFAULT now() NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "audit_logs_owner_created_idx" ON "audit_logs" USING btree ("owner_email","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "candles_instrument_tf_ts_idx" ON "historical_candles" USING btree ("instrument_id","timeframe","timestamp_utc");--> statement-breakpoint
CREATE UNIQUE INDEX "instruments_exchange_symbol_idx" ON "instruments" USING btree ("exchange","symbol");--> statement-breakpoint
CREATE INDEX "instruments_segment_idx" ON "instruments" USING btree ("segment","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "risk_profiles_owner_email_idx" ON "risk_profiles" USING btree ("owner_email");--> statement-breakpoint
CREATE INDEX "user_consents_owner_idx" ON "user_consents" USING btree ("owner_email","consent_type");--> statement-breakpoint
CREATE UNIQUE INDEX "user_profiles_owner_email_idx" ON "user_profiles" USING btree ("owner_email");