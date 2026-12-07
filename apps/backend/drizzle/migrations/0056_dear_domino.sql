CREATE TYPE "public"."location_accessibility" AS ENUM('OPEN', 'RESTRICTED', 'HIDDEN');--> statement-breakpoint
CREATE TYPE "public"."location_condition" AS ENUM('INTACT', 'DAMAGED', 'DESTROYED');--> statement-breakpoint
CREATE TYPE "public"."location_type" AS ENUM('WORLD', 'REGION', 'CITY', 'VILLAGE', 'CAVE', 'SITE', 'BUILDING', 'ROOM', 'SUBAREA');--> statement-breakpoint
CREATE TABLE "locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"parent_id" uuid,
	"location_type" "location_type" NOT NULL,
	"accessibility" "location_accessibility" DEFAULT 'OPEN' NOT NULL,
	"access_condition" text,
	"epithet" text,
	"condition" "location_condition" DEFAULT 'INTACT' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"gm_notes" text,
	"secret" text,
	"secret_revealed_at" timestamp with time zone,
	"connections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "locations_parent_not_self_check" CHECK ("locations"."parent_id" is null or "locations"."parent_id" <> "locations"."id"),
	CONSTRAINT "locations_access_condition_check" CHECK ("locations"."accessibility" <> 'OPEN' or "locations"."access_condition" is null),
	CONSTRAINT "locations_secret_revealed_check" CHECK ("locations"."secret_revealed_at" is null or "locations"."secret" is not null),
	CONSTRAINT "locations_description_length_check" CHECK (char_length("locations"."description") <= 50000),
	CONSTRAINT "locations_gm_notes_length_check" CHECK ("locations"."gm_notes" is null or char_length("locations"."gm_notes") between 1 and 20000),
	CONSTRAINT "locations_secret_length_check" CHECK ("locations"."secret" is null or char_length("locations"."secret") between 1 and 20000),
	CONSTRAINT "locations_access_condition_length_check" CHECK ("locations"."access_condition" is null or char_length("locations"."access_condition") between 1 and 2000),
	CONSTRAINT "locations_epithet_length_check" CHECK ("locations"."epithet" is null or char_length("locations"."epithet") between 1 and 160),
	CONSTRAINT "locations_connections_array_check" CHECK (jsonb_typeof("locations"."connections") = 'array')
);
--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "locations_asset_active_unique_idx" ON "locations" USING btree ("asset_id") WHERE "locations"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "locations_campaign_idx" ON "locations" USING btree ("campaign_id","id");--> statement-breakpoint
CREATE INDEX "locations_parent_idx" ON "locations" USING btree ("parent_id");