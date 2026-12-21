CREATE TYPE "public"."playlist_mood" AS ENUM('CALM', 'TENSION', 'MENACING', 'COMBAT', 'TRAVEL', 'FESTIVE', 'MYSTERY', 'SAD');--> statement-breakpoint
CREATE TYPE "public"."sound_kind" AS ENUM('AMBIENCE', 'EFFECT');--> statement-breakpoint
ALTER TYPE "public"."asset_media_role" ADD VALUE 'TRACK' BEFORE 'OTHER';--> statement-breakpoint
ALTER TYPE "public"."asset_type" ADD VALUE 'PLAYLIST';--> statement-breakpoint
ALTER TYPE "public"."asset_type" ADD VALUE 'SOUND';--> statement-breakpoint
CREATE TABLE "playlists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"mood" "playlist_mood" DEFAULT 'CALM' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"kind" "sound_kind" NOT NULL,
	"volume" integer DEFAULT 80 NOT NULL,
	"loop" boolean DEFAULT false NOT NULL,
	CONSTRAINT "sounds_volume_check" CHECK ("sounds"."volume" between 0 and 100)
);
--> statement-breakpoint
ALTER TABLE "encounters" ADD COLUMN "playlist_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "encounters" ADD COLUMN "sound_asset_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "ambience_asset_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "media_files" ADD COLUMN "duration_seconds" integer;--> statement-breakpoint
ALTER TABLE "media_uploads" ADD COLUMN "duration_seconds" integer;--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD COLUMN "playlist_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD COLUMN "ambience_asset_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "storylines" ADD COLUMN "playlist_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "playlists" ADD CONSTRAINT "playlists_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playlists" ADD CONSTRAINT "playlists_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sounds" ADD CONSTRAINT "sounds_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sounds" ADD CONSTRAINT "sounds_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "playlists_asset_active_unique_idx" ON "playlists" USING btree ("asset_id") WHERE "playlists"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "playlists_campaign_idx" ON "playlists" USING btree ("campaign_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "sounds_asset_active_unique_idx" ON "sounds" USING btree ("asset_id") WHERE "sounds"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "sounds_campaign_idx" ON "sounds" USING btree ("campaign_id","id");--> statement-breakpoint
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_duration_check" CHECK ("media_files"."duration_seconds" is null or "media_files"."duration_seconds" between 0 and 86400);