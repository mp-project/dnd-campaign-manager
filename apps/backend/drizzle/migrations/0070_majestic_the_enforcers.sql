ALTER TYPE "public"."storyline_section_kind" ADD VALUE 'SIDE';--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD COLUMN "variants" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD COLUMN "entry_condition" jsonb;--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD COLUMN "repeatable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD COLUMN "next_storyline_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD CONSTRAINT "storyline_sections_side_check" CHECK ("storyline_sections"."kind"::text = 'SIDE' or ("storyline_sections"."entry_condition" is null and not "storyline_sections"."repeatable"));--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD CONSTRAINT "storyline_sections_next_storyline_check" CHECK ("storyline_sections"."next_storyline_asset_id" is null or "storyline_sections"."kind"::text = 'END');