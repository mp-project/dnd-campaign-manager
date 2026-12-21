ALTER TYPE "public"."session_state" ADD VALUE 'RUNNING' BEFORE 'CANCELLED';--> statement-breakpoint
CREATE TABLE "game_table_arrivals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"sequence" integer GENERATED ALWAYS AS IDENTITY (sequence name "game_table_arrivals_sequence_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"session_id" uuid,
	"character_asset_id" uuid NOT NULL,
	"location_asset_id" uuid,
	"arrived_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_table_runs" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"campaign_id" uuid NOT NULL,
	"present_user_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"paused_at" timestamp with time zone,
	"paused_ms" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "game_table_runs_paused_check" CHECK ("game_table_runs"."paused_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "game_table_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"sequence" integer GENERATED ALWAYS AS IDENTITY (sequence name "game_table_visits_sequence_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"session_id" uuid,
	"section_id" uuid NOT NULL,
	"storyline_id" uuid NOT NULL,
	"section_asset_id" uuid NOT NULL,
	"outcome_key" text,
	"done_step_keys" text[] DEFAULT '{}'::text[] NOT NULL,
	"off_plan" boolean DEFAULT false NOT NULL,
	"previous_visit_id" uuid,
	"entered_at" timestamp with time zone NOT NULL,
	"left_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "game_table_arrivals" ADD CONSTRAINT "game_table_arrivals_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_table_arrivals" ADD CONSTRAINT "game_table_arrivals_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_table_arrivals" ADD CONSTRAINT "game_table_arrivals_character_asset_id_assets_id_fk" FOREIGN KEY ("character_asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_table_arrivals" ADD CONSTRAINT "game_table_arrivals_location_asset_id_assets_id_fk" FOREIGN KEY ("location_asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_table_runs" ADD CONSTRAINT "game_table_runs_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_table_runs" ADD CONSTRAINT "game_table_runs_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_table_visits" ADD CONSTRAINT "game_table_visits_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_table_visits" ADD CONSTRAINT "game_table_visits_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_table_visits" ADD CONSTRAINT "game_table_visits_section_id_storyline_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."storyline_sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_table_arrivals_campaign_idx" ON "game_table_arrivals" USING btree ("campaign_id","character_asset_id","sequence");--> statement-breakpoint
CREATE INDEX "game_table_arrivals_session_idx" ON "game_table_arrivals" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "game_table_arrivals_location_idx" ON "game_table_arrivals" USING btree ("location_asset_id");--> statement-breakpoint
CREATE INDEX "game_table_runs_campaign_idx" ON "game_table_runs" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "game_table_visits_current_unique_idx" ON "game_table_visits" USING btree ("campaign_id") WHERE "game_table_visits"."left_at" is null;--> statement-breakpoint
CREATE INDEX "game_table_visits_campaign_idx" ON "game_table_visits" USING btree ("campaign_id","sequence");--> statement-breakpoint
CREATE INDEX "game_table_visits_session_idx" ON "game_table_visits" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "game_table_visits_section_idx" ON "game_table_visits" USING btree ("section_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_campaign_running_unique_idx" ON "sessions" USING btree ("campaign_id") WHERE "sessions"."started_at" is not null and "sessions"."played_at" is null and "sessions"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_running_check" CHECK (("sessions"."state"::text = 'RUNNING') = ("sessions"."started_at" is not null and "sessions"."played_at" is null));