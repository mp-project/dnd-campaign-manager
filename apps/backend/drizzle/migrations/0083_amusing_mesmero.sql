ALTER TABLE "notes" ADD COLUMN "history_owner_id" uuid;--> statement-breakpoint
-- Notes written before: their history stays with the author when the note is private or the author
-- isn't a game master or editor of the campaign now (players, and people who left).
UPDATE "notes" AS n SET "history_owner_id" = n."created_by"
WHERE n."created_by" <> '00000000-0000-4000-8000-000000000001'
  AND (
    n."visibility" = 'PRIVATE'
    OR NOT EXISTS (
      SELECT 1 FROM "campaign_memberships" AS m
      WHERE m."campaign_id" = n."campaign_id" AND m."user_id" = n."created_by"
        AND m."role" = 'EDITOR' AND m."status" = 'ACTIVE' AND m."deleted_at" IS NULL
    )
  );
