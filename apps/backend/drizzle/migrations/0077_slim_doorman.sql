CREATE TYPE "public"."session_reminder_kind" AS ENUM('START', 'ANSWER');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'SESSION_REMINDER';--> statement-breakpoint
CREATE TABLE "session_reminders" (
	"session_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"kind" "session_reminder_kind" NOT NULL,
	"due_for" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_reminders_pk" PRIMARY KEY("session_id","kind","due_for")
);
--> statement-breakpoint
ALTER TABLE "session_reminders" ADD CONSTRAINT "session_reminders_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_reminders" ADD CONSTRAINT "session_reminders_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_reminders_campaign_idx" ON "session_reminders" USING btree ("campaign_id");