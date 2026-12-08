-- Attunement is a yes/no (decision of 06.12.): "optional" items become "required". The magic
-- check names the column, so it goes while the type is swapped.
ALTER TABLE "items" DROP CONSTRAINT "items_magic_check";--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "attunement_mode" DROP DEFAULT;--> statement-breakpoint
ALTER TYPE "public"."item_attunement_mode" RENAME TO "item_attunement_mode_old";--> statement-breakpoint
CREATE TYPE "public"."item_attunement_mode" AS ENUM('NONE', 'REQUIRED');--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "attunement_mode" SET DATA TYPE "public"."item_attunement_mode" USING (CASE WHEN "attunement_mode"::text = 'OPTIONAL' THEN 'REQUIRED' ELSE "attunement_mode"::text END)::"public"."item_attunement_mode";--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "attunement_mode" SET DEFAULT 'NONE';--> statement-breakpoint
DROP TYPE "public"."item_attunement_mode_old";--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_magic_check" CHECK ("items"."is_magical" = ("items"."rarity" is not null)
        and "items"."is_magical" = ("items"."magic_item_type" is not null)
        and ("items"."category" <> 'MAGIC_ITEM' or "items"."is_magical")
        and ("items"."is_magical" or ("items"."magic_bonus" = 0 and "items"."attunement_mode" = 'NONE'
          and "items"."charges_maximum" is null and "items"."sentience" is null))
        and ("items"."magic_bonus" = 0 or "items"."category" in ('WEAPON', 'ARMOR', 'SHIELD'))
        and "items"."magic_bonus" between -5 and 10
        and ("items"."attunement_prerequisite" is null or "items"."attunement_mode" <> 'NONE')
        and ("items"."charges_maximum" is null or "items"."charges_maximum" between 1 and 1000)
        and ("items"."recharge" is null or "items"."charges_maximum" is not null));
