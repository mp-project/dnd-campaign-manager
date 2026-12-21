import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";

/**
 * What players of the campaign may do beyond reading (decided by the game master). Only rights that
 * something checks today; more come with their modules (own characters …).
 */
export const PlayerRightsSchema = z.strictObject({
  /** Share own notes with the group or selected players (not only with the game master). */
  shareNotes: z.boolean(),
  /** Track the live state of own characters (hit points, conditions, resources, rests). */
  changeHitPoints: z.boolean(),
  /** Run the inventory of own characters: equip, attune, use charges, add items of the compendium, drop and give them. */
  manageInventory: z.boolean(),
});

export type PlayerRights = z.infer<typeof PlayerRightsSchema>;
type PlayerRight = keyof PlayerRights;

const DEFAULT_PLAYER_RIGHTS: PlayerRights = { shareNotes: true, changeHitPoints: true, manageInventory: true };

/** The stored rights with defaults for every right never stored; a broken value falls back. */
export function playerRightsOf(stored: unknown): PlayerRights {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};

  return Object.fromEntries(
    (Object.keys(DEFAULT_PLAYER_RIGHTS) as PlayerRight[]).map((key) => {
      if (source[key] === undefined) return [key, DEFAULT_PLAYER_RIGHTS[key]];
      const parsed = PlayerRightsSchema.shape[key].safeParse(source[key]);
      if (!parsed.success) {
        warnFallback(parsed.error, "Stored player right no longer fits its schema; default used", { right: key });
        return [key, DEFAULT_PLAYER_RIGHTS[key]];
      }
      return [key, parsed.data];
    }),
  ) as PlayerRights;
}
