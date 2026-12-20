ALTER TABLE "game_table_runs" ADD COLUMN "shown_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "game_table_runs" ADD COLUMN "shown_variant_key" text;--> statement-breakpoint
ALTER TABLE "game_table_runs" ADD COLUMN "shown_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "game_table_runs" ADD CONSTRAINT "game_table_runs_shown_asset_id_assets_id_fk" FOREIGN KEY ("shown_asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_table_runs_shown_idx" ON "game_table_runs" USING btree ("shown_asset_id");