ALTER TYPE "public"."session_state" ADD VALUE 'PLAYED';--> statement-breakpoint
ALTER TABLE "sessions" DROP CONSTRAINT "sessions_state_dates_check";--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "played_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "played_minutes" integer;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "attendee_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "recap" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "protocol" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "protocol_shared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_played_minutes_check" CHECK ("sessions"."played_minutes" is null or "sessions"."played_minutes" between 1 and 1440);--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_recap_length_check" CHECK (char_length("sessions"."recap") <= 2000);--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_protocol_length_check" CHECK (char_length("sessions"."protocol") <= 50000);--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_state_dates_check" CHECK (("sessions"."state" = 'CANCELLED') = ("sessions"."cancelled_at" is not null) and ("sessions"."state"::text = 'PLAYED') = ("sessions"."played_at" is not null) and ("sessions"."state" <> 'DRAFT' or "sessions"."invited_at" is null) and ("sessions"."state" <> 'INVITED' or "sessions"."invited_at" is not null));