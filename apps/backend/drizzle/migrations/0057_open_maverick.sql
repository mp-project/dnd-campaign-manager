CREATE TYPE "public"."location_map_view" AS ENUM('ATLAS', 'BOARD');--> statement-breakpoint
CREATE TYPE "public"."location_marker_visibility" AS ENUM('GM_ONLY', 'WITH_LOCATION');--> statement-breakpoint
CREATE TABLE "location_markers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"label" text NOT NULL,
	"target_asset_id" uuid,
	"gm_note" text,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"show_label" boolean DEFAULT false NOT NULL,
	"visibility" "location_marker_visibility" DEFAULT 'GM_ONLY' NOT NULL,
	CONSTRAINT "location_markers_number_check" CHECK ("location_markers"."number" > 0),
	CONSTRAINT "location_markers_x_check" CHECK ("location_markers"."x" between 0 and 1),
	CONSTRAINT "location_markers_y_check" CHECK ("location_markers"."y" between 0 and 1),
	CONSTRAINT "location_markers_label_length_check" CHECK (char_length("location_markers"."label") between 1 and 120),
	CONSTRAINT "location_markers_gm_note_length_check" CHECK ("location_markers"."gm_note" is null or char_length("location_markers"."gm_note") between 1 and 2000)
);
--> statement-breakpoint
CREATE TABLE "location_positions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"view" "location_map_view" NOT NULL,
	"x" double precision,
	"y" double precision,
	CONSTRAINT "location_positions_x_check" CHECK ("location_positions"."x" is null or "location_positions"."x" between 0 and 1),
	CONSTRAINT "location_positions_y_check" CHECK ("location_positions"."y" is null or "location_positions"."y" between 0 and 1),
	CONSTRAINT "location_positions_point_check" CHECK (("location_positions"."x" is null) = ("location_positions"."y" is null))
);
--> statement-breakpoint
ALTER TABLE "location_markers" ADD CONSTRAINT "location_markers_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_markers" ADD CONSTRAINT "location_markers_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_markers" ADD CONSTRAINT "location_markers_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_positions" ADD CONSTRAINT "location_positions_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_positions" ADD CONSTRAINT "location_positions_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_positions" ADD CONSTRAINT "location_positions_asset_campaign_fk" FOREIGN KEY ("asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "location_markers_place_number_unique_idx" ON "location_markers" USING btree ("location_id","number") WHERE "location_markers"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "location_markers_campaign_idx" ON "location_markers" USING btree ("campaign_id","location_id");--> statement-breakpoint
CREATE INDEX "location_markers_target_idx" ON "location_markers" USING btree ("target_asset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "location_positions_place_view_unique_idx" ON "location_positions" USING btree ("location_id","view");--> statement-breakpoint
CREATE INDEX "location_positions_campaign_idx" ON "location_positions" USING btree ("campaign_id","view");