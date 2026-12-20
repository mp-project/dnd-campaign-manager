CREATE TYPE "public"."seasonal_theme" AS ENUM('WINTER');--> statement-breakpoint
CREATE TYPE "public"."seasonal_theme_mode" AS ENUM('OFF', 'ON', 'WINDOW');--> statement-breakpoint
CREATE TABLE "seasonal_theme_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"theme" "seasonal_theme" NOT NULL,
	"mode" "seasonal_theme_mode" NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	CONSTRAINT "seasonal_theme_settings_single_row_check" CHECK ("seasonal_theme_settings"."id" = 1),
	CONSTRAINT "seasonal_theme_settings_window_check" CHECK ("seasonal_theme_settings"."mode" <> 'WINDOW' or ("seasonal_theme_settings"."starts_at" is not null and "seasonal_theme_settings"."ends_at" is not null and "seasonal_theme_settings"."starts_at" < "seasonal_theme_settings"."ends_at"))
);
--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "seasonal_decor" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "seasonal_theme_settings" ADD CONSTRAINT "seasonal_theme_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;