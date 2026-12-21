DROP INDEX "campaigns_owner_slug_active_unique_idx";--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "created_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "created_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "event_outbox" ADD COLUMN "action_id" uuid;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "expiry_announced_at" timestamp with time zone;