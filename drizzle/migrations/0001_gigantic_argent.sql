CREATE TABLE "billing_records" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"subscription_id" text NOT NULL,
	"plan_code" text NOT NULL,
	"amount_inr" double precision DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"status" text DEFAULT 'RECORDED' NOT NULL,
	"gateway_ref" text DEFAULT '' NOT NULL,
	"created_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"plan_code" text DEFAULT 'FREE' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"billing_cycle" text DEFAULT 'MONTHLY' NOT NULL,
	"gateway" text DEFAULT 'NONE' NOT NULL,
	"gateway_subscription_id" text DEFAULT '' NOT NULL,
	"pocketbase_user_id" text DEFAULT '' NOT NULL,
	"current_period_end" text DEFAULT '' NOT NULL,
	"created_at" text DEFAULT now() NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "billing_records_owner_idx" ON "billing_records" USING btree ("owner_email","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_owner_email_idx" ON "subscriptions" USING btree ("owner_email");