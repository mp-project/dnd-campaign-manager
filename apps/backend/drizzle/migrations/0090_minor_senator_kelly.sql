CREATE TYPE "public"."campaign_kind" AS ENUM('CAMPAIGN', 'WORKBENCH');--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "kind" "campaign_kind" DEFAULT 'CAMPAIGN' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "campaigns_workbench_ruleset_unique_idx" ON "campaigns" USING btree ("ruleset_id") WHERE "campaigns"."kind" = 'WORKBENCH' and "campaigns"."deleted_at" is null;