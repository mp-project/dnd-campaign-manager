CREATE TYPE "public"."campaign_export_status" AS ENUM('PENDING', 'RUNNING', 'READY', 'FAILED');--> statement-breakpoint
CREATE TABLE "campaign_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"requested_by" uuid,
	"include_media" boolean NOT NULL,
	"status" "campaign_export_status" DEFAULT 'PENDING' NOT NULL,
	"progress_done" integer DEFAULT 0 NOT NULL,
	"progress_total" integer DEFAULT 0 NOT NULL,
	"counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"file_name" varchar(200) NOT NULL,
	"storage_key" varchar(500),
	"size_bytes" bigint,
	"failure" varchar(60),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	CONSTRAINT "campaign_exports_progress_check" CHECK ("campaign_exports"."progress_done" >= 0 and "campaign_exports"."progress_done" <= "campaign_exports"."progress_total"),
	CONSTRAINT "campaign_exports_ready_check" CHECK ("campaign_exports"."status" <> 'READY' or ("campaign_exports"."storage_key" is not null and "campaign_exports"."expires_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "campaign_exports" ADD CONSTRAINT "campaign_exports_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_exports" ADD CONSTRAINT "campaign_exports_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_exports_campaign_created_idx" ON "campaign_exports" USING btree ("campaign_id","created_at");--> statement-breakpoint
CREATE INDEX "campaign_exports_expires_idx" ON "campaign_exports" USING btree ("expires_at");