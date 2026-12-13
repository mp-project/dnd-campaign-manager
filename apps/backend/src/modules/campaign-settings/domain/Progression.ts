import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";

/** How characters reach their next level: by experience points (the ruleset's table) or by milestones the game master grants. */
export const PROGRESSION_MODES = ["XP", "MILESTONE"] as const;

/**
 * How the campaign's characters advance (decision of 13.12.): the mode, and whether hit points of a
 * new level may be rolled (else every level takes the class's fixed value).
 */
export const ProgressionSchema = z.strictObject({
  mode: z.enum(PROGRESSION_MODES),
  rollHitPoints: z.boolean(),
});

export type Progression = z.infer<typeof ProgressionSchema>;

const DEFAULT_PROGRESSION: Progression = { mode: "XP", rollHitPoints: false };

/** The stored setting with defaults for what was never stored; a broken value falls back. */
export function progressionOf(stored: unknown): Progression {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};

  return Object.fromEntries(
    (Object.keys(DEFAULT_PROGRESSION) as Array<keyof Progression>).map((key) => {
      if (source[key] === undefined) return [key, DEFAULT_PROGRESSION[key]];
      const parsed = ProgressionSchema.shape[key].safeParse(source[key]);
      if (!parsed.success) {
        warnFallback(parsed.error, "Stored progression setting no longer fits its schema; default used", { field: key });
        return [key, DEFAULT_PROGRESSION[key]];
      }
      return [key, parsed.data];
    }),
  ) as Progression;
}
