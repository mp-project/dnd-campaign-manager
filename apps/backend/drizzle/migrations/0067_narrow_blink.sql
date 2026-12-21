CREATE TYPE "public"."encounter_alignment" AS ENUM('GOOD', 'NEUTRAL', 'EVIL');--> statement-breakpoint
CREATE TYPE "public"."encounter_difficulty" AS ENUM('EASY', 'MEDIUM', 'HARD', 'DEADLY');--> statement-breakpoint
CREATE TYPE "public"."encounter_outcome" AS ENUM('VICTORY', 'DEFEAT', 'ESCAPE', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."encounter_state" AS ENUM('PLANNED', 'ACTIVE', 'COMPLETED', 'DISCARDED');--> statement-breakpoint
CREATE TYPE "public"."encounter_trigger" AS ENUM('ON_ENTER_LOCATION', 'TIME_OF_DAY', 'MANUAL', 'QUEST_CONDITION');--> statement-breakpoint
CREATE TYPE "public"."encounter_type" AS ENUM('COMBAT', 'PUZZLE', 'SOCIAL', 'EXPLORATION', 'EVENT', 'MIXED');--> statement-breakpoint
ALTER TYPE "public"."asset_media_role" ADD VALUE 'BATTLEMAP' BEFORE 'OTHER';--> statement-breakpoint
ALTER TYPE "public"."reputation_source" ADD VALUE 'ENCOUNTER';--> statement-breakpoint
CREATE TABLE "encounters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"type" "encounter_type" DEFAULT 'COMBAT' NOT NULL,
	"state" "encounter_state" DEFAULT 'PLANNED' NOT NULL,
	"outcome" "encounter_outcome",
	"location_asset_id" uuid,
	"opposing_alignment" "encounter_alignment",
	"trigger_timing" "encounter_trigger",
	"trigger_text" text,
	"description" text DEFAULT '' NOT NULL,
	"gm_notes" text,
	"difficulty_override" "encounter_difficulty",
	"party_size" integer,
	"party_level" integer,
	"phases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"challenges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"monsters" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"npcs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rewards" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"battlemap" jsonb,
	CONSTRAINT "encounters_outcome_check" CHECK (("encounters"."state"::text = 'COMPLETED') = ("encounters"."outcome" is not null)),
	CONSTRAINT "encounters_party_check" CHECK (("encounters"."party_size" is null) = ("encounters"."party_level" is null) and ("encounters"."party_size" is null or ("encounters"."party_size" between 1 and 10 and "encounters"."party_level" between 1 and 20))),
	CONSTRAINT "encounters_trigger_text_check" CHECK ("encounters"."trigger_text" is null or char_length("encounters"."trigger_text") between 1 and 500),
	CONSTRAINT "encounters_description_length_check" CHECK (char_length("encounters"."description") <= 50000),
	CONSTRAINT "encounters_gm_notes_length_check" CHECK ("encounters"."gm_notes" is null or char_length("encounters"."gm_notes") between 1 and 20000)
);
--> statement-breakpoint
ALTER TABLE "reputation_entries" DROP CONSTRAINT "reputation_entries_source_check";--> statement-breakpoint
ALTER TABLE "campaign_settings" ADD COLUMN "party" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "encounters_asset_active_unique_idx" ON "encounters" USING btree ("asset_id") WHERE "encounters"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "encounters_campaign_idx" ON "encounters" USING btree ("campaign_id","id");--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD CONSTRAINT "reputation_entries_source_check" CHECK (("reputation_entries"."source"::text in ('QUEST', 'ENCOUNTER')) = ("reputation_entries"."source_asset_id" is not null and "reputation_entries"."source_key" is not null));