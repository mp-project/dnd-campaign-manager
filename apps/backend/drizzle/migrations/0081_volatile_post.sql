CREATE TYPE "public"."campaign_import_status" AS ENUM('UPLOADING', 'CHECKING', 'CHECKED', 'APPLYING', 'DONE', 'FAILED');--> statement-breakpoint
CREATE TABLE "asset_origins" (
	"asset_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"origin_asset_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_origins_asset_id_pk" PRIMARY KEY("asset_id")
);
--> statement-breakpoint
CREATE TABLE "campaign_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"requested_by" uuid,
	"content_type" varchar(60) NOT NULL,
	"file_name" varchar(255) NOT NULL,
	"mime_type" varchar(100) NOT NULL,
	"size_bytes" bigint NOT NULL,
	"part_size_bytes" integer NOT NULL,
	"storage_key" varchar(500) NOT NULL,
	"storage_upload_id" varchar(500),
	"status" "campaign_import_status" DEFAULT 'UPLOADING' NOT NULL,
	"progress_done" integer DEFAULT 0 NOT NULL,
	"progress_total" integer DEFAULT 0 NOT NULL,
	"preview" jsonb,
	"options" jsonb,
	"result" jsonb,
	"failure" varchar(60),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checked_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "campaign_imports_progress_check" CHECK ("campaign_imports"."progress_done" >= 0 and "campaign_imports"."progress_done" <= "campaign_imports"."progress_total"),
	CONSTRAINT "campaign_imports_size_check" CHECK ("campaign_imports"."size_bytes" > 0 and "campaign_imports"."part_size_bytes" > 0)
);
--> statement-breakpoint
ALTER TABLE "asset_origins" ADD CONSTRAINT "asset_origins_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_origins" ADD CONSTRAINT "asset_origins_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD CONSTRAINT "campaign_imports_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD CONSTRAINT "campaign_imports_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_origins_campaign_origin_idx" ON "asset_origins" USING btree ("campaign_id","origin_asset_id");--> statement-breakpoint
CREATE INDEX "campaign_imports_campaign_created_idx" ON "campaign_imports" USING btree ("campaign_id","created_at");--> statement-breakpoint
CREATE INDEX "campaign_imports_expires_idx" ON "campaign_imports" USING btree ("expires_at");