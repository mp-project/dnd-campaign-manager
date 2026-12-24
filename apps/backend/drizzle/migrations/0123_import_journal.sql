ALTER TYPE "public"."campaign_import_status" ADD VALUE 'PAUSED';--> statement-breakpoint
CREATE TABLE "campaign_import_journal" (
	"import_id" uuid NOT NULL,
	"kind" varchar(10) NOT NULL,
	"file" varchar(60) NOT NULL,
	"key" varchar(255) NOT NULL,
	"asset_id" uuid,
	"target_id" uuid,
	"result" jsonb,
	"complete" boolean DEFAULT true NOT NULL,
	"later" boolean DEFAULT false NOT NULL,
	CONSTRAINT "campaign_import_journal_import_id_kind_file_key_pk" PRIMARY KEY("import_id","kind","file","key")
);
--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD COLUMN "write_runs" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_imports" ADD COLUMN "heartbeat_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaign_import_journal" ADD CONSTRAINT "campaign_import_journal_import_id_campaign_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."campaign_imports"("id") ON DELETE cascade ON UPDATE no action;