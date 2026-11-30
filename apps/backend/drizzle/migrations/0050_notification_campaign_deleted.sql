ALTER TYPE "public"."notification_kind" ADD VALUE IF NOT EXISTS 'CAMPAIGN_DELETED';--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "announced_at" timestamp with time zone;