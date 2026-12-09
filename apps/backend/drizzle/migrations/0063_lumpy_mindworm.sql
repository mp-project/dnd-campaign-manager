CREATE TYPE "public"."reputation_source" AS ENUM('START', 'MANUAL');--> statement-breakpoint
CREATE TABLE "reputation_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"subject_asset_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reputation_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"updated_by" uuid,
	"campaign_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"subject_asset_id" uuid NOT NULL,
	"sequence" bigint GENERATED ALWAYS AS IDENTITY (sequence name "reputation_entries_sequence_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"delta" integer NOT NULL,
	"points_after" integer NOT NULL,
	"source" "reputation_source" NOT NULL,
	"note" text,
	"reverses_entry_id" uuid,
	CONSTRAINT "reputation_entries_points_check" CHECK ("reputation_entries"."points_after" between -100 and 100),
	CONSTRAINT "reputation_entries_delta_check" CHECK ("reputation_entries"."delta" between -200 and 200),
	CONSTRAINT "reputation_entries_note_check" CHECK (("reputation_entries"."source" <> 'MANUAL' or "reputation_entries"."reverses_entry_id" is not null or "reputation_entries"."note" is not null) and ("reputation_entries"."note" is null or char_length("reputation_entries"."note") between 1 and 500))
);
--> statement-breakpoint
ALTER TABLE "campaign_settings" ADD COLUMN "reputation" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "reputation_accounts" ADD CONSTRAINT "reputation_accounts_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reputation_accounts" ADD CONSTRAINT "reputation_accounts_subject_campaign_fk" FOREIGN KEY ("subject_asset_id","campaign_id") REFERENCES "public"."assets"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD CONSTRAINT "reputation_entries_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD CONSTRAINT "reputation_entries_account_id_reputation_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."reputation_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD CONSTRAINT "reputation_entries_reverses_fk" FOREIGN KEY ("reverses_entry_id") REFERENCES "public"."reputation_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reputation_accounts_subject_active_unique_idx" ON "reputation_accounts" USING btree ("subject_asset_id") WHERE "reputation_accounts"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "reputation_accounts_campaign_idx" ON "reputation_accounts" USING btree ("campaign_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "reputation_entries_reverses_unique_idx" ON "reputation_entries" USING btree ("reverses_entry_id") WHERE "reputation_entries"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "reputation_entries_account_idx" ON "reputation_entries" USING btree ("account_id","sequence");--> statement-breakpoint
CREATE INDEX "reputation_entries_campaign_idx" ON "reputation_entries" USING btree ("campaign_id","sequence");