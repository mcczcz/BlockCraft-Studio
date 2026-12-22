CREATE TABLE "ai_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"active_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "storage_bytes" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "storage_mib" integer DEFAULT 1024 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "ai_daily" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "ai_per_minute" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "ai_concurrent" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "ai_budget_cents" integer DEFAULT 5000 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "ai_spend_day" date;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "ai_spent_units" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_requests_user_started_idx" ON "ai_requests" USING btree ("user_id","started_at");