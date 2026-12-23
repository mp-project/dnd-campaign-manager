CREATE TYPE "public"."marketplace_report_decision" AS ENUM('NO_ACTION', 'ACTION_TAKEN');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'MARKETPLACE_REPORT_RECEIVED' BEFORE 'CONTENT_UPDATE';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'MARKETPLACE_REPORT_DECIDED' BEFORE 'CONTENT_UPDATE';--> statement-breakpoint
ALTER TABLE "marketplace_reports" DROP CONSTRAINT "marketplace_reports_package_id_marketplace_packages_id_fk";
--> statement-breakpoint
ALTER TABLE "marketplace_reports" DROP CONSTRAINT "marketplace_reports_reporter_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "marketplace_reports" ALTER COLUMN "package_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "marketplace_reports" ALTER COLUMN "reporter_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "marketplace_reports" ADD COLUMN "package_title" varchar(120);--> statement-breakpoint
UPDATE "marketplace_reports" r SET "package_title" = p."title" FROM "marketplace_packages" p WHERE p."id" = r."package_id";--> statement-breakpoint
ALTER TABLE "marketplace_reports" ALTER COLUMN "package_title" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "marketplace_reports" ADD COLUMN "decision" "marketplace_report_decision";--> statement-breakpoint
ALTER TABLE "marketplace_reports" ADD CONSTRAINT "marketplace_reports_package_id_marketplace_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."marketplace_packages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_reports" ADD CONSTRAINT "marketplace_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "marketplace_reports_reporter_user_idx" ON "marketplace_reports" USING btree ("reporter_id");