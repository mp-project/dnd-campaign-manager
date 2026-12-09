ALTER TYPE "public"."reputation_source" ADD VALUE 'SHARE';--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD COLUMN "caused_by_entry_id" uuid;--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD CONSTRAINT "reputation_entries_caused_by_fk" FOREIGN KEY ("caused_by_entry_id") REFERENCES "public"."reputation_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reputation_entries_caused_by_idx" ON "reputation_entries" USING btree ("caused_by_entry_id");--> statement-breakpoint
ALTER TABLE "reputation_entries" ADD CONSTRAINT "reputation_entries_share_check" CHECK (("reputation_entries"."source"::text = 'SHARE') = ("reputation_entries"."caused_by_entry_id" is not null));