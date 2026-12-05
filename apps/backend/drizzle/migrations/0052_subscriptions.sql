CREATE TYPE "public"."subscription_plan" AS ENUM('FREE', 'PLUS', 'PRO');--> statement-breakpoint
CREATE TYPE "public"."subscription_source" AS ENUM('MANUAL');--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"plan" "subscription_plan" NOT NULL,
	"source" "subscription_source" NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;