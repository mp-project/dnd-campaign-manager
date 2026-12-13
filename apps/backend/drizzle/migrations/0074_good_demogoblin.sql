ALTER TABLE "campaign_settings" ADD COLUMN "progression" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "experience" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "milestone_level" smallint;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_experience_check" CHECK ("characters"."experience" between 0 and 10000000);--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_milestone_level_check" CHECK ("characters"."milestone_level" is null or "characters"."milestone_level" between 1 and 20);