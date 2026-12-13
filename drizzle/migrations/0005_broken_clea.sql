CREATE TABLE "paper_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"starting_capital_inr" double precision DEFAULT 100000 NOT NULL,
	"cash_balance_inr" double precision DEFAULT 100000 NOT NULL,
	"realized_pnl_inr" double precision DEFAULT 0 NOT NULL,
	"total_charges_inr" double precision DEFAULT 0 NOT NULL,
	"created_at" text DEFAULT now() NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paper_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"account_id" text NOT NULL,
	"instrument_id" text NOT NULL,
	"symbol" text NOT NULL,
	"exchange" text DEFAULT 'NSE' NOT NULL,
	"side" text NOT NULL,
	"qty" integer NOT NULL,
	"fill_price" double precision NOT NULL,
	"charges_inr" double precision DEFAULT 0 NOT NULL,
	"realized_pnl_inr" double precision DEFAULT 0 NOT NULL,
	"data_status" text DEFAULT 'HISTORICAL' NOT NULL,
	"status" text DEFAULT 'FILLED' NOT NULL,
	"created_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paper_positions" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"account_id" text NOT NULL,
	"instrument_id" text NOT NULL,
	"symbol" text NOT NULL,
	"exchange" text DEFAULT 'NSE' NOT NULL,
	"qty" integer DEFAULT 0 NOT NULL,
	"avg_entry_price" double precision NOT NULL,
	"stop_loss" double precision DEFAULT 0 NOT NULL,
	"target_1" double precision DEFAULT 0 NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "paper_accounts_owner_email_idx" ON "paper_accounts" USING btree ("owner_email");--> statement-breakpoint
CREATE INDEX "paper_orders_owner_created_idx" ON "paper_orders" USING btree ("owner_email","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "paper_positions_owner_inst_idx" ON "paper_positions" USING btree ("owner_email","instrument_id");