CREATE TYPE "public"."daily_update_status" AS ENUM('work', 'leave');--> statement-breakpoint
CREATE TABLE "daily_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"work_date" date NOT NULL,
	"status" "daily_update_status" DEFAULT 'work' NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"blockers" text DEFAULT '' NOT NULL,
	"note_color" text DEFAULT 'yellow' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "daily_updates" ADD CONSTRAINT "daily_updates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "daily_updates_user_date_idx" ON "daily_updates" USING btree ("user_id","work_date");--> statement-breakpoint
CREATE INDEX "daily_updates_date_idx" ON "daily_updates" USING btree ("work_date");