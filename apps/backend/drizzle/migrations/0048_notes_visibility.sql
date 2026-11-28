CREATE TYPE "public"."note_category" AS ENUM('NOTE', 'HANDOUT', 'LORE', 'CLUE', 'JOURNAL');--> statement-breakpoint
CREATE TYPE "public"."note_visibility" AS ENUM('PRIVATE', 'GM_ONLY', 'SELECTED', 'ALL');--> statement-breakpoint
ALTER TABLE "campaign_settings" ADD COLUMN "player_rights" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "category" "note_category" DEFAULT 'NOTE' NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "visibility" "note_visibility" DEFAULT 'GM_ONLY' NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "visible_to" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "pinned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_visible_to_check" CHECK (("notes"."visibility" = 'SELECTED') = (jsonb_array_length("notes"."visible_to") > 0));--> statement-breakpoint
-- The old note types become categories.
UPDATE "notes" SET "category" = CASE "note_type"
  WHEN 'HANDOUT' THEN 'HANDOUT'::"note_category"
  WHEN 'LORE' THEN 'LORE'::"note_category"
  WHEN 'EXPLANATION' THEN 'LORE'::"note_category"
  WHEN 'PLAYER_SECRET' THEN 'CLUE'::"note_category"
  ELSE 'NOTE'::"note_category"
END;--> statement-breakpoint
-- Notes shared through content shares keep their readers: all players, or the selected ones.
UPDATE "notes" AS n SET "visibility" = 'ALL'
FROM "content_shares" AS s
WHERE s."asset_id" = n."asset_id" AND s."campaign_id" = n."campaign_id"
  AND s."audience" = 'ALL_PLAYERS' AND (s."expires_at" IS NULL OR s."expires_at" > now());--> statement-breakpoint
UPDATE "notes" AS n SET "visibility" = 'SELECTED', "visible_to" = shared."user_ids"
FROM (
  SELECT s."asset_id", s."campaign_id", jsonb_agg(DISTINCT m."user_id") AS "user_ids"
  FROM "content_shares" AS s
  JOIN "content_share_recipients" AS r ON r."content_share_id" = s."id"
  JOIN "campaign_memberships" AS m ON m."id" = r."campaign_membership_id"
  WHERE s."audience" = 'SELECTED_PLAYERS' AND (s."expires_at" IS NULL OR s."expires_at" > now())
  GROUP BY s."asset_id", s."campaign_id"
) AS shared
WHERE shared."asset_id" = n."asset_id" AND shared."campaign_id" = n."campaign_id" AND n."visibility" <> 'ALL';--> statement-breakpoint
-- Notes are no longer shared; their recipients go with the shares (cascade).
DELETE FROM "content_shares" AS s USING "assets" AS a WHERE a."id" = s."asset_id" AND a."asset_type" = 'NOTE';
