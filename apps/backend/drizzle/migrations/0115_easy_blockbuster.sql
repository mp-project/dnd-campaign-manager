ALTER TABLE "item_instances" DROP CONSTRAINT "item_instances_owner_check";--> statement-breakpoint
ALTER TABLE "item_instances" DROP CONSTRAINT "item_instances_text_check";--> statement-breakpoint
ALTER TABLE "item_instances" ADD COLUMN "quick_access" varchar(60);--> statement-breakpoint
ALTER TABLE "item_instances" ADD CONSTRAINT "item_instances_owner_check" CHECK (("item_instances"."owner_type" = 'UNASSIGNED') = ("item_instances"."owner_asset_id" is null)
        and ("item_instances"."owner_type" = 'ACTOR' or (not "item_instances"."equipped" and not "item_instances"."attuned" and "item_instances"."quick_access" is null)));--> statement-breakpoint
ALTER TABLE "item_instances" ADD CONSTRAINT "item_instances_text_check" CHECK (("item_instances"."custom_name" is null or char_length("item_instances"."custom_name") >= 1)
        and ("item_instances"."quick_access" is null or char_length("item_instances"."quick_access") >= 1)
        and ("item_instances"."notes" is null or char_length("item_instances"."notes") between 1 and 50000));