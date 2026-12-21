CREATE TABLE "asset_translations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"language" varchar(8) NOT NULL,
	"title" varchar(200),
	"summary" varchar(500),
	"texts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "asset_translations_texts_check" CHECK (jsonb_typeof("asset_translations"."texts") = 'object')
);
--> statement-breakpoint
DROP INDEX "assets_campaign_translation_idx";--> statement-breakpoint
DROP INDEX "asset_media_primary_active_unique_idx";--> statement-breakpoint
ALTER TABLE "asset_media" ADD COLUMN "language" varchar(8);--> statement-breakpoint
ALTER TABLE "asset_media" ADD COLUMN "translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "asset_translations" ADD CONSTRAINT "asset_translations_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_translations" ADD CONSTRAINT "asset_translations_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_translations_asset_language_active_unique_idx" ON "asset_translations" USING btree ("asset_id","language") WHERE "asset_translations"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "asset_translations_campaign_language_idx" ON "asset_translations" USING btree ("campaign_id","language");--> statement-breakpoint
CREATE INDEX "asset_translations_title_search_idx" ON "asset_translations" USING gin (lower(immutable_unaccent(coalesce("title", ''))) gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "asset_media_primary_active_unique_idx" ON "asset_media" USING btree ("asset_id","role",coalesce("language", '')) WHERE "asset_media"."deleted_at" is null and "asset_media"."is_primary" = true;--> statement-breakpoint
ALTER TABLE "assets" DROP COLUMN "translation_group_id";