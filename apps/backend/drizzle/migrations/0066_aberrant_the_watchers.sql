CREATE TYPE "public"."quest_state" AS ENUM('PLANNED', 'OFFERED', 'ACCEPTED', 'COMPLETED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."quest_type" AS ENUM('MAIN', 'SIDE', 'WORLD');--> statement-breakpoint
ALTER TYPE "public"."reputation_source" ADD VALUE 'QUEST';--> statement-breakpoint
CREATE TABLE "quests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"type" "quest_type" DEFAULT 'SIDE' NOT NULL,
	"state" "quest_state" DEFAULT 'PLANNED' NOT NULL,
	"giver_asset_id" uuid,
	"hand_in_asset_id" uuid,
	"location_asset_id" uuid,
	"description" text DEFAULT '' NOT NULL,
	"gm_notes" text,
	"goals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"prerequisites" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rewards" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"repeatable" boolean DEFAULT false NOT NULL,
	"max_runs" integer,
	"run" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "quests_runs_check" CHECK ("quests"."run" >= 1 and ("quests"."max_runs" is null or ("quests"."repeatable" and "quests"."max_runs" between 1 and 100 and "quests"."run" <= "quests"."max_runs"))),
	CONSTRAINT "quests_description_length_check" CHECK (char_length("quests"."description") <= 50000),
	CONSTRAINT "quests_gm_notes_length_check" CHECK ("quests"."gm_notes" is null or char_length("quests"."gm_notes") between 1 and 20000)
);
--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD COLUMN "source_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD COLUMN "source_key" text;--> statement-breakpoint
ALTER TABLE "quests" ADD CONSTRAINT "quests_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quests" ADD CONSTRAINT "quests_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quests_asset_active_unique_idx" ON "quests" USING btree ("asset_id") WHERE "quests"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "quests_campaign_idx" ON "quests" USING btree ("campaign_id","id");--> statement-breakpoint
CREATE INDEX "reputation_entries_source_idx" ON "reputation_entries" USING btree ("source_asset_id","source_key");--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD CONSTRAINT "reputation_entries_source_check" CHECK (("reputation_entries"."source"::text = 'QUEST') = ("reputation_entries"."source_asset_id" is not null and "reputation_entries"."source_key" is not null));