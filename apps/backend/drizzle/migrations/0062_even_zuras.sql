ALTER TABLE "npcs" ADD COLUMN "level" integer;--> statement-breakpoint
ALTER TABLE "npcs" ADD CONSTRAINT "npcs_level_check" CHECK ("npcs"."level" is null or "npcs"."level" between 1 and 20);