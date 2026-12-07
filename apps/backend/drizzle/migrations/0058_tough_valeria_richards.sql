CREATE TYPE "public"."npc_attitude" AS ENUM('HOSTILE', 'SUSPICIOUS', 'NEUTRAL', 'FRIENDLY', 'ALLIED');--> statement-breakpoint
CREATE TYPE "public"."npc_life_status" AS ENUM('ALIVE', 'DEAD', 'MISSING', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."npc_role" AS ENUM('ALLY', 'AUTHORITY', 'SCHOLAR', 'MERCHANT', 'MENTOR', 'CRIMINAL', 'NEUTRAL');--> statement-breakpoint
CREATE TABLE "npcs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"role" "npc_role" DEFAULT 'NEUTRAL' NOT NULL,
	"role_label" text,
	"attitude" "npc_attitude" DEFAULT 'NEUTRAL' NOT NULL,
	"life_status" "npc_life_status" DEFAULT 'ALIVE' NOT NULL,
	"species_asset_id" uuid,
	"species_text" text,
	"location_asset_id" uuid,
	"epithet" text,
	"appearance" text,
	"voice" text,
	"description" text DEFAULT '' NOT NULL,
	"gm_notes" text,
	"secret" text,
	"secret_revealed_at" timestamp with time zone,
	CONSTRAINT "npcs_species_one_check" CHECK ("npcs"."species_asset_id" is null or "npcs"."species_text" is null),
	CONSTRAINT "npcs_secret_revealed_check" CHECK ("npcs"."secret_revealed_at" is null or "npcs"."secret" is not null),
	CONSTRAINT "npcs_description_length_check" CHECK (char_length("npcs"."description") <= 50000),
	CONSTRAINT "npcs_gm_notes_length_check" CHECK ("npcs"."gm_notes" is null or char_length("npcs"."gm_notes") between 1 and 20000),
	CONSTRAINT "npcs_secret_length_check" CHECK ("npcs"."secret" is null or char_length("npcs"."secret") between 1 and 20000),
	CONSTRAINT "npcs_appearance_length_check" CHECK ("npcs"."appearance" is null or char_length("npcs"."appearance") between 1 and 2000),
	CONSTRAINT "npcs_voice_length_check" CHECK ("npcs"."voice" is null or char_length("npcs"."voice") between 1 and 500),
	CONSTRAINT "npcs_epithet_length_check" CHECK ("npcs"."epithet" is null or char_length("npcs"."epithet") between 1 and 160),
	CONSTRAINT "npcs_role_label_length_check" CHECK ("npcs"."role_label" is null or char_length("npcs"."role_label") between 1 and 80),
	CONSTRAINT "npcs_species_text_length_check" CHECK ("npcs"."species_text" is null or char_length("npcs"."species_text") between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "npcs" ADD CONSTRAINT "npcs_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "npcs" ADD CONSTRAINT "npcs_species_asset_id_assets_id_fk" FOREIGN KEY ("species_asset_id") REFERENCES "public"."assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "npcs" ADD CONSTRAINT "npcs_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "npcs_asset_active_unique_idx" ON "npcs" USING btree ("asset_id") WHERE "npcs"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "npcs_campaign_idx" ON "npcs" USING btree ("campaign_id","id");--> statement-breakpoint
CREATE INDEX "npcs_location_idx" ON "npcs" USING btree ("campaign_id","location_asset_id");