CREATE TABLE "event_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"handler" text,
	"name" text NOT NULL,
	"campaign_id" uuid,
	"actor_id" uuid,
	"occurred_at" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"relayed_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "event_outbox_event_handler_unique_idx" ON "event_outbox" USING btree ("event_id","handler");--> statement-breakpoint
CREATE UNIQUE INDEX "event_outbox_event_unique_idx" ON "event_outbox" USING btree ("event_id") WHERE "event_outbox"."handler" is null;--> statement-breakpoint
CREATE INDEX "event_outbox_open_idx" ON "event_outbox" USING btree ("created_at") WHERE "event_outbox"."completed_at" is null and "event_outbox"."failed_at" is null;