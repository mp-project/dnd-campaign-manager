CREATE TYPE "public"."storyline_position_view" AS ENUM('BOARD', 'FOCUS');--> statement-breakpoint
CREATE TABLE "campaign_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_set" boolean DEFAULT false NOT NULL,
	"set_at" timestamp with time zone,
	CONSTRAINT "campaign_flags_name_length_check" CHECK (char_length("campaign_flags"."name") between 1 and 120),
	CONSTRAINT "campaign_flags_description_length_check" CHECK ("campaign_flags"."description" is null or char_length("campaign_flags"."description") between 1 and 500),
	CONSTRAINT "campaign_flags_set_at_check" CHECK ("campaign_flags"."is_set" = ("campaign_flags"."set_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "storyline_section_positions" (
	"section_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"view" "storyline_position_view" NOT NULL,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "storyline_section_positions_pk" PRIMARY KEY("section_id","view")
);
--> statement-breakpoint
ALTER TABLE "storyline_sections" ADD COLUMN "effects" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "storylines" ADD COLUMN "routes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_flags" ADD CONSTRAINT "campaign_flags_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storyline_section_positions" ADD CONSTRAINT "storyline_section_positions_section_id_storyline_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."storyline_sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storyline_section_positions" ADD CONSTRAINT "storyline_section_positions_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_flags_campaign_name_active_unique_idx" ON "campaign_flags" USING btree ("campaign_id",lower("name")) WHERE "campaign_flags"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "storyline_section_positions_campaign_idx" ON "storyline_section_positions" USING btree ("campaign_id");