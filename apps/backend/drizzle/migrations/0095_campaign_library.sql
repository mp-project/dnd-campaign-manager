-- A value added with ALTER TYPE can't be used in the same transaction (the index below), so the type is replaced.
ALTER TYPE "public"."campaign_kind" RENAME TO "campaign_kind_old";--> statement-breakpoint
CREATE TYPE "public"."campaign_kind" AS ENUM('CAMPAIGN', 'WORKBENCH', 'LIBRARY');--> statement-breakpoint
DROP INDEX "campaigns_workbench_ruleset_unique_idx";--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "kind" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "kind" SET DATA TYPE "public"."campaign_kind" USING "kind"::text::"public"."campaign_kind";--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "kind" SET DEFAULT 'CAMPAIGN';--> statement-breakpoint
DROP TYPE "public"."campaign_kind_old";--> statement-breakpoint
CREATE UNIQUE INDEX "campaigns_workbench_ruleset_unique_idx" ON "campaigns" USING btree ("ruleset_id") WHERE "campaigns"."kind" = 'WORKBENCH' and "campaigns"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "campaigns_library_owner_unique_idx" ON "campaigns" USING btree ("owner_user_id") WHERE "campaigns"."kind" = 'LIBRARY' and "campaigns"."deleted_at" is null;
