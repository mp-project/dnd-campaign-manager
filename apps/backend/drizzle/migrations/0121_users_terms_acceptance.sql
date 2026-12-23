ALTER TABLE "users" ADD COLUMN "terms_accepted_version" varchar(32);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "terms_accepted_at" timestamp with time zone;