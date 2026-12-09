CREATE TYPE "public"."actor_alignment" AS ENUM('LAWFUL_GOOD', 'NEUTRAL_GOOD', 'CHAOTIC_GOOD', 'LAWFUL_NEUTRAL', 'NEUTRAL', 'CHAOTIC_NEUTRAL', 'LAWFUL_EVIL', 'NEUTRAL_EVIL', 'CHAOTIC_EVIL', 'UNALIGNED', 'ANY');--> statement-breakpoint
CREATE TYPE "public"."actor_creature_type" AS ENUM('ABERRATION', 'BEAST', 'CELESTIAL', 'CONSTRUCT', 'DRAGON', 'ELEMENTAL', 'FEY', 'FIEND', 'GIANT', 'HUMANOID', 'MONSTROSITY', 'OOZE', 'PLANT', 'UNDEAD');--> statement-breakpoint
CREATE TYPE "public"."actor_size" AS ENUM('TINY', 'SMALL', 'MEDIUM', 'LARGE', 'HUGE', 'GARGANTUAN');--> statement-breakpoint
CREATE TYPE "public"."monster_knowledge" AS ENUM('APPEARANCE', 'KNOWN', 'FULL');--> statement-breakpoint
CREATE TABLE "actors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"size" "actor_size" DEFAULT 'MEDIUM' NOT NULL,
	"creature_type" "actor_creature_type" DEFAULT 'HUMANOID' NOT NULL,
	"creature_subtype" text,
	"alignment" "actor_alignment",
	"abilities" jsonb NOT NULL,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"speeds" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"senses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"languages" jsonb NOT NULL,
	"defenses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"combat" jsonb NOT NULL,
	"traits" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "monsters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"challenge_rating" varchar(4) DEFAULT '1' NOT NULL,
	"experience_points" integer,
	"habitats" text[] DEFAULT '{}'::text[] NOT NULL,
	"epithet" text,
	"description" text DEFAULT '' NOT NULL,
	"gm_notes" text,
	"loot" jsonb DEFAULT '{"items":[],"coins":[]}'::jsonb NOT NULL,
	"source_ref" jsonb,
	"knowledge" "monster_knowledge" DEFAULT 'APPEARANCE' NOT NULL,
	"revealed_sections" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "monsters_challenge_rating_check" CHECK (challenge_rating in ('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '1/8', '1/4', '1/2')),
	CONSTRAINT "monsters_experience_points_check" CHECK ("monsters"."experience_points" is null or "monsters"."experience_points" between 0 and 1000000)
);
--> statement-breakpoint
ALTER TABLE "actors" ADD CONSTRAINT "actors_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "actors" ADD CONSTRAINT "actors_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monsters" ADD CONSTRAINT "monsters_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monsters" ADD CONSTRAINT "monsters_actor_id_actors_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monsters" ADD CONSTRAINT "monsters_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "actors_asset_active_unique_idx" ON "actors" USING btree ("asset_id") WHERE "actors"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "actors_campaign_idx" ON "actors" USING btree ("campaign_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "monsters_asset_active_unique_idx" ON "monsters" USING btree ("asset_id") WHERE "monsters"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "monsters_actor_active_unique_idx" ON "monsters" USING btree ("actor_id") WHERE "monsters"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "monsters_campaign_idx" ON "monsters" USING btree ("campaign_id","id");