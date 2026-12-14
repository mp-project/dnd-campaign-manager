CREATE TYPE "public"."session_mode" AS ENUM('ONLINE', 'IN_PERSON');--> statement-breakpoint
CREATE TYPE "public"."session_response" AS ENUM('YES', 'MAYBE', 'NO');--> statement-breakpoint
CREATE TYPE "public"."session_state" AS ENUM('DRAFT', 'INVITED', 'CANCELLED');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'SESSION_INVITATION';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'SESSION_RESCHEDULED';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'SESSION_CANCELLED';--> statement-breakpoint
CREATE TABLE "session_responses" (
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"response" "session_response" NOT NULL,
	"responded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_responses_pk" PRIMARY KEY("session_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"state" "session_state" DEFAULT 'DRAFT' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"mode" "session_mode" DEFAULT 'ONLINE' NOT NULL,
	"place" text,
	"announcement" text DEFAULT '' NOT NULL,
	"agenda" text DEFAULT '' NOT NULL,
	"start_section_asset_id" uuid,
	"prepared_asset_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"participant_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"reply_by" timestamp with time zone,
	"invitation_message" text,
	"invited_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "sessions_number_check" CHECK ("sessions"."number" >= 1),
	CONSTRAINT "sessions_ends_check" CHECK ("sessions"."ends_at" is null or "sessions"."ends_at" > "sessions"."starts_at"),
	CONSTRAINT "sessions_reply_by_check" CHECK ("sessions"."reply_by" is null or "sessions"."reply_by" <= "sessions"."starts_at"),
	CONSTRAINT "sessions_place_length_check" CHECK ("sessions"."place" is null or char_length("sessions"."place") between 1 and 200),
	CONSTRAINT "sessions_announcement_length_check" CHECK (char_length("sessions"."announcement") <= 10000),
	CONSTRAINT "sessions_agenda_length_check" CHECK (char_length("sessions"."agenda") <= 20000),
	CONSTRAINT "sessions_message_length_check" CHECK ("sessions"."invitation_message" is null or char_length("sessions"."invitation_message") between 1 and 2000),
	CONSTRAINT "sessions_state_dates_check" CHECK (("sessions"."state" = 'CANCELLED') = ("sessions"."cancelled_at" is not null) and ("sessions"."state" = 'DRAFT') = ("sessions"."invited_at" is null and "sessions"."cancelled_at" is null) and ("sessions"."state" <> 'INVITED' or "sessions"."invited_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "session_responses" ADD CONSTRAINT "session_responses_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_responses" ADD CONSTRAINT "session_responses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_responses" ADD CONSTRAINT "session_responses_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_responses_campaign_idx" ON "session_responses" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_asset_active_unique_idx" ON "sessions" USING btree ("asset_id") WHERE "sessions"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_campaign_number_unique_idx" ON "sessions" USING btree ("campaign_id","number") WHERE "sessions"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "sessions_campaign_starts_idx" ON "sessions" USING btree ("campaign_id","starts_at");--> statement-breakpoint
CREATE INDEX "sessions_participants_idx" ON "sessions" USING gin ("participant_ids");