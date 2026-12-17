ALTER TYPE "public"."campaign_kind" ADD VALUE 'OFFICIAL' BEFORE 'LIBRARY';--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD COLUMN "auto_confirm" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD COLUMN "follow_ups" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "marketplace_packages" ADD COLUMN "offered_on_create" boolean DEFAULT false NOT NULL;