CREATE TYPE "public"."storyline_end_kind" AS ENUM('GOOD', 'BITTER', 'BAD', 'OPEN');--> statement-breakpoint
CREATE TYPE "public"."storyline_section_kind" AS ENUM('START', 'SCENE', 'END');--> statement-breakpoint
CREATE TYPE "public"."storyline_state" AS ENUM('PLANNED', 'RUNNING', 'COMPLETED', 'ABANDONED');--> statement-breakpoint
CREATE TYPE "public"."storyline_structure" AS ENUM('LINEAR', 'BRANCHING');--> statement-breakpoint
ALTER TYPE "public"."asset_type" ADD VALUE 'STORYLINE_SECTION' BEFORE 'SESSION';--> statement-breakpoint
CREATE TABLE "storyline_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"storyline_id" uuid NOT NULL,
	"act_key" text,
	"kind" "storyline_section_kind" DEFAULT 'SCENE' NOT NULL,
	"end_kind" "storyline_end_kind",
	"location_asset_id" uuid,
	"description" text DEFAULT '' NOT NULL,
	"read_aloud" text DEFAULT '' NOT NULL,
	"gm_notes" text,
	"epilogue" text,
	"outcomes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"archived_with_storyline" boolean DEFAULT false NOT NULL,
	CONSTRAINT "storyline_sections_end_kind_check" CHECK (("storyline_sections"."kind"::text = 'END') = ("storyline_sections"."end_kind" is not null)),
	CONSTRAINT "storyline_sections_epilogue_check" CHECK ("storyline_sections"."epilogue" is null or "storyline_sections"."kind"::text = 'END'),
	CONSTRAINT "storyline_sections_text_length_check" CHECK (char_length("storyline_sections"."description") <= 50000 and char_length("storyline_sections"."read_aloud") <= 20000 and ("storyline_sections"."epilogue" is null or char_length("storyline_sections"."epilogue") <= 20000)),
	CONSTRAINT "storyline_sections_gm_notes_length_check" CHECK ("storyline_sections"."gm_notes" is null or char_length("storyline_sections"."gm_notes") between 1 and 20000)
);
--> statement-breakpoint
CREATE TABLE "storylines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"structure" "storyline_structure" DEFAULT 'BRANCHING' NOT NULL,
	"state" "storyline_state" DEFAULT 'PLANNED' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"gm_notes" text,
	"acts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"connections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "storylines_description_length_check" CHECK (char_length("storylines"."description") <= 50000),
	CONSTRAINT "storylines_gm_notes_length_check" CHECK ("storylines"."gm_notes" is null or char_length("storylines"."gm_notes") between 1 and 20000)
);
--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD CONSTRAINT "storyline_sections_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD CONSTRAINT "storyline_sections_storyline_id_storylines_id_fk" FOREIGN KEY ("storyline_id") REFERENCES "public"."storylines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD CONSTRAINT "storyline_sections_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storylines" ADD CONSTRAINT "storylines_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storylines" ADD CONSTRAINT "storylines_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "storyline_sections_asset_active_unique_idx" ON "storyline_sections" USING btree ("asset_id") WHERE "storyline_sections"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "storyline_sections_storyline_idx" ON "storyline_sections" USING btree ("storyline_id");--> statement-breakpoint
CREATE INDEX "storyline_sections_campaign_idx" ON "storyline_sections" USING btree ("campaign_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "storylines_asset_active_unique_idx" ON "storylines" USING btree ("asset_id") WHERE "storylines"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "storylines_campaign_idx" ON "storylines" USING btree ("campaign_id","id");