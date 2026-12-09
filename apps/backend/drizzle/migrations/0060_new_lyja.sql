CREATE TYPE "public"."faction_state" AS ENUM('ACTIVE', 'WEAKENED', 'DISSOLVED');--> statement-breakpoint
CREATE TYPE "public"."faction_type" AS ENUM('GUARD', 'ORDER', 'GUILD', 'UNDERGROUND', 'REALM', 'LEAGUE');--> statement-breakpoint
ALTER TYPE "public"."asset_type" ADD VALUE 'FACTION' BEFORE 'MONSTER';--> statement-breakpoint
CREATE TABLE "factions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"type" "faction_type" DEFAULT 'GUILD' NOT NULL,
	"state" "faction_state" DEFAULT 'ACTIVE' NOT NULL,
	"seat_location_asset_id" uuid,
	"approx_members" integer,
	"epithet" text,
	"emblem" text,
	"motto" text,
	"goals" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"gm_notes" text,
	"secret" text,
	"secret_revealed_at" timestamp with time zone,
	CONSTRAINT "factions_secret_revealed_check" CHECK ("factions"."secret_revealed_at" is null or "factions"."secret" is not null),
	CONSTRAINT "factions_approx_members_check" CHECK ("factions"."approx_members" is null or "factions"."approx_members" between 0 and 100000000),
	CONSTRAINT "factions_description_length_check" CHECK (char_length("factions"."description") <= 50000),
	CONSTRAINT "factions_goals_length_check" CHECK (char_length("factions"."goals") <= 5000),
	CONSTRAINT "factions_gm_notes_length_check" CHECK ("factions"."gm_notes" is null or char_length("factions"."gm_notes") between 1 and 20000),
	CONSTRAINT "factions_secret_length_check" CHECK ("factions"."secret" is null or char_length("factions"."secret") between 1 and 20000),
	CONSTRAINT "factions_emblem_length_check" CHECK ("factions"."emblem" is null or char_length("factions"."emblem") between 1 and 500),
	CONSTRAINT "factions_motto_length_check" CHECK ("factions"."motto" is null or char_length("factions"."motto") between 1 and 200),
	CONSTRAINT "factions_epithet_length_check" CHECK ("factions"."epithet" is null or char_length("factions"."epithet") between 1 and 160)
);
--> statement-breakpoint
ALTER TABLE "asset_links" ADD COLUMN "symmetric" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "factions" ADD CONSTRAINT "factions_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "factions" ADD CONSTRAINT "factions_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "factions_asset_active_unique_idx" ON "factions" USING btree ("asset_id") WHERE "factions"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "factions_campaign_idx" ON "factions" USING btree ("campaign_id","id");--> statement-breakpoint
CREATE INDEX "factions_seat_idx" ON "factions" USING btree ("campaign_id","seat_location_asset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "asset_links_symmetric_unique_idx" ON "asset_links" USING btree ("campaign_id",least("source_asset_id", "target_asset_id"),greatest("source_asset_id", "target_asset_id"),"relation_type") WHERE "asset_links"."deleted_at" is null and "asset_links"."symmetric" = true;