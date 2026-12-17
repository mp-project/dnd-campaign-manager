CREATE TABLE "campaign_support_accesses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"admin_id" uuid NOT NULL,
	"editing" boolean NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaign_support_accesses" ADD CONSTRAINT "campaign_support_accesses_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_support_accesses" ADD CONSTRAINT "campaign_support_accesses_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_support_accesses_campaign_idx" ON "campaign_support_accesses" USING btree ("campaign_id","opened_at");--> statement-breakpoint
CREATE INDEX "campaign_support_accesses_admin_idx" ON "campaign_support_accesses" USING btree ("admin_id","opened_at");