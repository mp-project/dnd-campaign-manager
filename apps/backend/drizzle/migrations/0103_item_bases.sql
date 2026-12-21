ALTER TABLE "items" DROP CONSTRAINT "items_magic_check";--> statement-breakpoint
ALTER TABLE "items" DROP CONSTRAINT "items_definition_types_check";--> statement-breakpoint
ALTER TABLE "item_instances" ADD COLUMN "base_item_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "base_item" jsonb;--> statement-breakpoint
ALTER TABLE "item_instances" ADD CONSTRAINT "item_instances_base_item_asset_id_assets_id_fk" FOREIGN KEY ("base_item_asset_id") REFERENCES "public"."assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_instances_base_item_idx" ON "item_instances" USING btree ("base_item_asset_id") WHERE "item_instances"."deleted_at" is null and "item_instances"."base_item_asset_id" is not null;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_magic_check" CHECK ("items"."is_magical" = ("items"."rarity" is not null)
        and "items"."is_magical" = ("items"."magic_item_type" is not null)
        and ("items"."category" <> 'MAGIC_ITEM' or "items"."is_magical")
        and ("items"."is_magical" or ("items"."magic_bonus" = 0 and "items"."attunement_mode" = 'NONE'
          and "items"."charges_maximum" is null and "items"."sentience" is null))
        and ("items"."magic_bonus" = 0 or "items"."category" in ('WEAPON', 'ARMOR', 'SHIELD') or "items"."base_item" is not null)
        and ("items"."base_item" is null or "items"."category" = 'MAGIC_ITEM')
        and "items"."magic_bonus" between -5 and 10
        and ("items"."attunement_prerequisite" is null or "items"."attunement_mode" <> 'NONE')
        and ("items"."charges_maximum" is null or "items"."charges_maximum" between 1 and 1000)
        and ("items"."recharge" is null or "items"."charges_maximum" is not null));--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_definition_types_check" CHECK (jsonb_typeof("items"."weapon_properties") = 'array'
        and jsonb_typeof("items"."effects") = 'array'
        and jsonb_typeof("items"."feature_grants") = 'array'
        and jsonb_typeof("items"."spells") = 'array'
        and ("items"."recharge" is null or jsonb_typeof("items"."recharge") = 'object')
        and ("items"."sentience" is null or jsonb_typeof("items"."sentience") = 'object')
        and ("items"."base_item" is null or jsonb_typeof("items"."base_item") = 'object'));