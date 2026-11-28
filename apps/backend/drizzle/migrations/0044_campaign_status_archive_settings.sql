CREATE TABLE "campaign_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"table_rules" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
-- Hand fix: the slug index's predicate names the old enum, so it goes before the type changes.
DROP INDEX "campaigns_owner_slug_active_unique_idx";--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "status" SET DEFAULT 'PREPARING'::text;--> statement-breakpoint
-- Hand fix: archiving leaves the status (now the game state) and becomes archived_at. An archived
-- campaign gets back the state it had before the archiving (its last DRAFT/ACTIVE in the history,
-- DRAFT being in preparation now), ACTIVE when the history doesn't know it.
UPDATE "campaigns" AS c SET "archived_at" = c."updated_at", "status" = COALESCE((
  SELECT CASE p."new_value" #>> '{}' WHEN 'DRAFT' THEN 'PREPARING' ELSE p."new_value" #>> '{}' END
  FROM "entity_change_fields" AS p
  WHERE p."entity_type" = 'campaign' AND p."entity_id" = c."id" AND p."field" = 'status'
    AND p."new_value" #>> '{}' IN ('DRAFT', 'ACTIVE')
  ORDER BY p."entity_version" DESC LIMIT 1
), 'ACTIVE') WHERE c."status" = 'ARCHIVED';--> statement-breakpoint
UPDATE "campaigns" SET "status" = 'PREPARING' WHERE "status" = 'DRAFT';--> statement-breakpoint
-- The history keeps values a restore writes back, so they follow. An old archiving entry (status
-- ARCHIVED) becomes the state the campaign had before it, so undoing it changes no status; such a
-- campaign comes back with POST /campaigns/:campaignId/restore, which the history records as usual.
UPDATE "entity_change_fields" AS f SET "new_value" = to_jsonb(COALESCE((
  SELECT CASE p."new_value" #>> '{}' WHEN 'DRAFT' THEN 'PREPARING' ELSE p."new_value" #>> '{}' END
  FROM "entity_change_fields" AS p
  WHERE p."entity_type" = 'campaign' AND p."entity_id" = f."entity_id" AND p."field" = 'status'
    AND p."entity_version" < f."entity_version" AND p."new_value" #>> '{}' IN ('DRAFT', 'ACTIVE')
  ORDER BY p."entity_version" DESC LIMIT 1
), 'ACTIVE')) WHERE f."entity_type" = 'campaign' AND f."field" = 'status' AND f."new_value" = '"ARCHIVED"'::jsonb;--> statement-breakpoint
UPDATE "entity_change_fields" SET "new_value" = '"PREPARING"'::jsonb WHERE "entity_type" = 'campaign' AND "field" = 'status' AND "new_value" = '"DRAFT"'::jsonb;--> statement-breakpoint
DROP TYPE "public"."campaign_status";--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('PREPARING', 'ACTIVE', 'PAUSED', 'COMPLETED');--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "status" SET DEFAULT 'PREPARING'::"public"."campaign_status";--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "status" SET DATA TYPE "public"."campaign_status" USING "status"::"public"."campaign_status";--> statement-breakpoint
ALTER TABLE "campaign_settings" ADD CONSTRAINT "campaign_settings_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_settings_campaign_id_unique_idx" ON "campaign_settings" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "campaigns_owner_slug_active_unique_idx" ON "campaigns" USING btree ("owner_user_id","slug") WHERE "campaigns"."deleted_at" is null and "campaigns"."archived_at" is null;
