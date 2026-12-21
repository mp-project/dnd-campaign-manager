CREATE TYPE "public"."character_ability_method" AS ENUM('STANDARD_ARRAY', 'ROLLED', 'FREE');--> statement-breakpoint
CREATE TYPE "public"."character_alignment" AS ENUM('LAWFUL_GOOD', 'NEUTRAL_GOOD', 'CHAOTIC_GOOD', 'LAWFUL_NEUTRAL', 'NEUTRAL', 'CHAOTIC_NEUTRAL', 'LAWFUL_EVIL', 'NEUTRAL_EVIL', 'CHAOTIC_EVIL', 'UNALIGNED', 'ANY');--> statement-breakpoint
CREATE TABLE "characters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"player_id" uuid,
	"ability_method" character_ability_method DEFAULT 'FREE' NOT NULL,
	"abilities" jsonb NOT NULL,
	"species" jsonb,
	"background" jsonb,
	"classes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"feats" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"alignment" character_alignment,
	"age" varchar(60),
	"height" varchar(60),
	"weight" varchar(60),
	"appearance" text,
	"personality" text,
	"ideals" text,
	"bonds" text,
	"flaws" text,
	"backstory" text,
	"gm_notes" text,
	CONSTRAINT "characters_classes_array_check" CHECK (jsonb_typeof("characters"."classes") = 'array'),
	CONSTRAINT "characters_feats_array_check" CHECK (jsonb_typeof("characters"."feats") = 'array'),
	CONSTRAINT "characters_texts_length_check" CHECK (coalesce(char_length("characters"."appearance"), 0) <= 5000
        and coalesce(char_length("characters"."personality"), 0) <= 5000
        and coalesce(char_length("characters"."ideals"), 0) <= 5000
        and coalesce(char_length("characters"."bonds"), 0) <= 5000
        and coalesce(char_length("characters"."flaws"), 0) <= 5000
        and coalesce(char_length("characters"."backstory"), 0) <= 50000
        and coalesce(char_length("characters"."gm_notes"), 0) <= 50000)
);
--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_player_id_users_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "characters_asset_active_unique_idx" ON "characters" USING btree ("asset_id") WHERE "characters"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "characters_campaign_player_idx" ON "characters" USING btree ("campaign_id","player_id");