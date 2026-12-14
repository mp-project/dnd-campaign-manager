CREATE TYPE "public"."chronicle_entry_kind" AS ENUM('STORY', 'NPC', 'LOCATION', 'ITEM', 'QUEST', 'COMBAT', 'REWARD', 'REPUTATION', 'NOTE', 'CHARACTER', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."chronicle_entry_visibility" AS ENUM('GM_ONLY', 'PLAYERS');--> statement-breakpoint
CREATE TABLE "chronicle_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"session_id" uuid,
	"kind" "chronicle_entry_kind" NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"text" text,
	"code" text,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"subject_asset_id" uuid,
	"visibility" "chronicle_entry_visibility" DEFAULT 'GM_ONLY' NOT NULL,
	"visible_to" uuid[],
	"open_thread" boolean DEFAULT false NOT NULL,
	"resolved_at" timestamp with time zone,
	"source_event_id" uuid,
	CONSTRAINT "chronicle_entries_text_or_code_check" CHECK (("chronicle_entries"."text" is null) <> ("chronicle_entries"."code" is null)),
	CONSTRAINT "chronicle_entries_text_length_check" CHECK ("chronicle_entries"."text" is null or char_length("chronicle_entries"."text") between 1 and 4000),
	CONSTRAINT "chronicle_entries_resolved_check" CHECK ("chronicle_entries"."resolved_at" is null or "chronicle_entries"."open_thread"),
	CONSTRAINT "chronicle_entries_visible_to_check" CHECK ("chronicle_entries"."visible_to" is null or "chronicle_entries"."visibility" = 'PLAYERS')
);
--> statement-breakpoint
ALTER TABLE "chronicle_entries" ADD CONSTRAINT "chronicle_entries_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chronicle_entries" ADD CONSTRAINT "chronicle_entries_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chronicle_entries_campaign_occurred_idx" ON "chronicle_entries" USING btree ("campaign_id","occurred_at","id");--> statement-breakpoint
CREATE INDEX "chronicle_entries_session_idx" ON "chronicle_entries" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chronicle_entries_source_event_unique_idx" ON "chronicle_entries" USING btree ("source_event_id");