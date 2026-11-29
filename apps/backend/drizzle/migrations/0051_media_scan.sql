ALTER TABLE "media_files" ADD COLUMN "scan_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "media_files" ADD COLUMN "scan_after" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "media_files" ADD COLUMN "scanned_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "media_files_scan_idx" ON "media_files" USING btree ("scan_after","created_at") WHERE "media_files"."status" = 'PENDING' and "media_files"."deleted_at" is null;