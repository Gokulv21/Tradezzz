CREATE TABLE "execution_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"signal_id" text DEFAULT '' NOT NULL,
	"broker_code" text DEFAULT 'NONE' NOT NULL,
	"symbol" text NOT NULL,
	"exchange" text DEFAULT 'NSE' NOT NULL,
	"side" text NOT NULL,
	"qty" integer NOT NULL,
	"order_price" double precision NOT NULL,
	"stop_loss" double precision DEFAULT 0 NOT NULL,
	"target_1" double precision DEFAULT 0 NOT NULL,
	"execution_mode" text DEFAULT 'USER_CONFIRMED' NOT NULL,
	"idempotency_key" text NOT NULL,
	"broker_order_id" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'BLOCKED_COMPLIANCE' NOT NULL,
	"rejection_reason" text DEFAULT '' NOT NULL,
	"created_at" text DEFAULT now() NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "execution_orders_owner_idem_idx" ON "execution_orders" USING btree ("owner_email","idempotency_key");--> statement-breakpoint
CREATE INDEX "execution_orders_owner_created_idx" ON "execution_orders" USING btree ("owner_email","created_at");