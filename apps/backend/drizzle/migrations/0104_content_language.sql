ALTER TABLE "assets" ADD COLUMN "language" varchar(8);--> statement-breakpoint
ALTER TABLE "campaign_settings" ADD COLUMN "content_filter" jsonb DEFAULT '{}'::jsonb NOT NULL;