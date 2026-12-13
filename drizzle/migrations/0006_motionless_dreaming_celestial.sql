CREATE TABLE "broker_connections" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"broker_code" text NOT NULL,
	"display_name" text NOT NULL,
	"status" text DEFAULT 'DISCONNECTED' NOT NULL,
	"permission_scope" text DEFAULT 'READ_ONLY' NOT NULL,
	"token_ref" text DEFAULT '' NOT NULL,
	"last_sync_at" text DEFAULT '' NOT NULL,
	"expires_at" text DEFAULT '' NOT NULL,
	"created_at" text DEFAULT now() NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolio_holdings" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"broker_connection_id" text NOT NULL,
	"symbol" text NOT NULL,
	"exchange" text DEFAULT 'NSE' NOT NULL,
	"sector" text DEFAULT 'General' NOT NULL,
	"qty" integer DEFAULT 0 NOT NULL,
	"avg_price" double precision NOT NULL,
	"last_price" double precision NOT NULL,
	"invested_inr" double precision NOT NULL,
	"current_value_inr" double precision NOT NULL,
	"unrealized_pnl_inr" double precision NOT NULL,
	"data_status" text DEFAULT 'LIVE' NOT NULL,
	"synced_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "broker_connections_owner_broker_idx" ON "broker_connections" USING btree ("owner_email","broker_code");--> statement-breakpoint
CREATE INDEX "portfolio_holdings_owner_idx" ON "portfolio_holdings" USING btree ("owner_email","symbol");