CREATE TABLE "tradezzz_notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_email" text NOT NULL,
	"org_id" text,
	"category" text DEFAULT 'SIGNAL' NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"symbol" text DEFAULT '' NOT NULL,
	"data_status" text DEFAULT 'HISTORICAL' NOT NULL,
	"dedupe_key" text DEFAULT '' NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "tradezzz_notifications_owner_read_idx" ON "tradezzz_notifications" USING btree ("owner_email","is_read","created_at");
