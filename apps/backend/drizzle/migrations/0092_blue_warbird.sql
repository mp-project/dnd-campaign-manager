CREATE TABLE "account_sign_ins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"session" varchar(16) NOT NULL,
	"signed_in_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_sign_ins" ADD CONSTRAINT "account_sign_ins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_sign_ins_user_idx" ON "account_sign_ins" USING btree ("user_id","signed_in_at");--> statement-breakpoint
CREATE INDEX "entity_change_events_actor_idx" ON "entity_change_events" USING btree ("actor_id","seq");