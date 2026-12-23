CREATE TYPE "public"."user_lock_ground" AS ENUM('TERMS', 'LAW');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "locked_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "lock_reason" varchar(1000);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "lock_ground" "user_lock_ground";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "lock_reported" boolean;--> statement-breakpoint
CREATE INDEX "users_locked_until_idx" ON "users" USING btree ("locked_until") WHERE "users"."status" = 'LOCKED' and "users"."locked_until" is not null;