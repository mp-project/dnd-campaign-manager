CREATE TYPE "public"."marketplace_package_kind" AS ENUM('CONTENT', 'CAMPAIGN');--> statement-breakpoint
CREATE TYPE "public"."marketplace_report_reason" AS ENUM('COPYRIGHT', 'OFFENSIVE', 'SPAM', 'BROKEN', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."marketplace_version_status" AS ENUM('BUILDING', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'FAILED');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'MARKETPLACE_APPROVED';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'MARKETPLACE_REJECTED';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'MARKETPLACE_LOCKED';--> statement-breakpoint
CREATE TABLE "marketplace_adoptions" (
	"package_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "marketplace_adoptions_package_id_user_id_pk" PRIMARY KEY("package_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "marketplace_package_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_id" uuid NOT NULL,
	"label" varchar(20) NOT NULL,
	"changelog" text,
	"title" varchar(120) NOT NULL,
	"summary" varchar(200) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"language" varchar(12) NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"asset_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"source_campaign_id" uuid,
	"ruleset_code" varchar(100),
	"edition_year" integer,
	"status" "marketplace_version_status" DEFAULT 'BUILDING' NOT NULL,
	"storage_key" varchar(500),
	"size_bytes" bigint,
	"counts" jsonb,
	"contents" jsonb,
	"failure" varchar(60),
	"submitted_by" uuid,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"built_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"review_reason" text,
	"review_note" text
);
--> statement-breakpoint
CREATE TABLE "marketplace_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "marketplace_package_kind" NOT NULL,
	"author_id" uuid NOT NULL,
	"source_campaign_id" uuid,
	"listed_version_id" uuid,
	"title" varchar(120) NOT NULL,
	"summary" varchar(200) NOT NULL,
	"language" varchar(12) NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"edition_year" integer,
	"adoption_count" integer DEFAULT 0 NOT NULL,
	"locked_at" timestamp with time zone,
	"lock_reason" text,
	"withdrawn_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"listed_at" timestamp with time zone,
	CONSTRAINT "marketplace_packages_adoptions_check" CHECK ("marketplace_packages"."adoption_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "marketplace_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_id" uuid NOT NULL,
	"reporter_id" uuid NOT NULL,
	"reason" "marketplace_report_reason" NOT NULL,
	"text" varchar(1000),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD COLUMN "package_version_id" uuid;--> statement-breakpoint
ALTER TABLE "marketplace_adoptions" ADD CONSTRAINT "marketplace_adoptions_package_id_marketplace_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."marketplace_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_adoptions" ADD CONSTRAINT "marketplace_adoptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_package_versions" ADD CONSTRAINT "marketplace_package_versions_package_id_marketplace_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."marketplace_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_package_versions" ADD CONSTRAINT "marketplace_package_versions_source_campaign_id_campaigns_id_fk" FOREIGN KEY ("source_campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_package_versions" ADD CONSTRAINT "marketplace_package_versions_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_packages" ADD CONSTRAINT "marketplace_packages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_packages" ADD CONSTRAINT "marketplace_packages_source_campaign_id_campaigns_id_fk" FOREIGN KEY ("source_campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_reports" ADD CONSTRAINT "marketplace_reports_package_id_marketplace_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."marketplace_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_reports" ADD CONSTRAINT "marketplace_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "marketplace_package_versions_label_idx" ON "marketplace_package_versions" USING btree ("package_id","label");--> statement-breakpoint
CREATE INDEX "marketplace_package_versions_status_idx" ON "marketplace_package_versions" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE INDEX "marketplace_packages_author_idx" ON "marketplace_packages" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "marketplace_packages_listed_idx" ON "marketplace_packages" USING btree ("listed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "marketplace_reports_reporter_idx" ON "marketplace_reports" USING btree ("package_id","reporter_id");--> statement-breakpoint
CREATE INDEX "marketplace_reports_open_idx" ON "marketplace_reports" USING btree ("resolved_at","created_at");