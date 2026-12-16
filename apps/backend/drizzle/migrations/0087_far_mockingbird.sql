CREATE TYPE "public"."content_source_kind" AS ENUM('OFFICIAL', 'PACKAGE');--> statement-breakpoint
CREATE TYPE "public"."official_release_status" AS ENUM('BUILDING', 'READY', 'FAILED');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'CONTENT_UPDATE';--> statement-breakpoint
CREATE TABLE "content_installs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"source_kind" "content_source_kind" NOT NULL,
	"source_id" uuid NOT NULL,
	"version_id" uuid,
	"installed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "official_releases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ruleset_id" uuid NOT NULL,
	"label" varchar(20) NOT NULL,
	"note" text,
	"status" "official_release_status" DEFAULT 'BUILDING' NOT NULL,
	"storage_key" varchar(500),
	"size_bytes" bigint,
	"counts" jsonb,
	"failure" varchar(60),
	"released_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "asset_origins" ADD COLUMN "install_id" uuid;--> statement-breakpoint
ALTER TABLE "asset_origins" ADD COLUMN "synced_seq" bigint;--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD COLUMN "package_id" uuid;--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD COLUMN "official_release_id" uuid;--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD COLUMN "update_install_id" uuid;--> statement-breakpoint
ALTER TABLE "content_installs" ADD CONSTRAINT "content_installs_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "official_releases" ADD CONSTRAINT "official_releases_ruleset_id_rulesets_id_fk" FOREIGN KEY ("ruleset_id") REFERENCES "public"."rulesets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "official_releases" ADD CONSTRAINT "official_releases_released_by_users_id_fk" FOREIGN KEY ("released_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_installs_campaign_source_idx" ON "content_installs" USING btree ("campaign_id","source_kind","source_id");--> statement-breakpoint
CREATE INDEX "content_installs_source_idx" ON "content_installs" USING btree ("source_kind","source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "official_releases_ruleset_label_idx" ON "official_releases" USING btree ("ruleset_id","label");--> statement-breakpoint
CREATE INDEX "official_releases_ruleset_ready_idx" ON "official_releases" USING btree ("ruleset_id","ready_at");--> statement-breakpoint
ALTER TABLE "asset_origins" ADD CONSTRAINT "asset_origins_install_id_content_installs_id_fk" FOREIGN KEY ("install_id") REFERENCES "public"."content_installs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD CONSTRAINT "campaign_imports_official_release_id_official_releases_id_fk" FOREIGN KEY ("official_release_id") REFERENCES "public"."official_releases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD CONSTRAINT "campaign_imports_update_install_id_content_installs_id_fk" FOREIGN KEY ("update_install_id") REFERENCES "public"."content_installs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_origins_install_idx" ON "asset_origins" USING btree ("install_id");