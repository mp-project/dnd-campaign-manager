-- The campaign's settings live in campaign_settings now; the generic field was never used.
DELETE FROM "entity_change_fields" WHERE "entity_type" = 'campaign' AND "field" = 'settings';--> statement-breakpoint
ALTER TABLE "campaigns" DROP COLUMN "settings";
