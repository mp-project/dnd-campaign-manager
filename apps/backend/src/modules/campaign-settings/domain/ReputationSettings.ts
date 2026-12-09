import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";

/**
 * Whether the campaign keeps the group's reputation (decision of 09.12.): off until the game master
 * switches it on. Off hides every reputation route (404); stored accounts stay. `sharePercent`: the
 * share of a change at a faction or district that moves the place above along (0 = none).
 */
const REPUTATION_SHARE_PERCENTS = [0, 10, 25, 50] as const;

export const ReputationSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  sharePercent: z.union(REPUTATION_SHARE_PERCENTS.map((value) => z.literal(value))),
});

export type ReputationSettings = z.infer<typeof ReputationSettingsSchema>;

const DEFAULT_REPUTATION_SETTINGS: ReputationSettings = { enabled: false, sharePercent: 25 };

/** The stored reputation settings with defaults for what was never stored; a broken value falls back. */
export function reputationSettingsOf(stored: unknown): ReputationSettings {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};

  return Object.fromEntries(
    (Object.keys(DEFAULT_REPUTATION_SETTINGS) as Array<keyof ReputationSettings>).map((key) => {
      if (source[key] === undefined) return [key, DEFAULT_REPUTATION_SETTINGS[key]];
      const parsed = ReputationSettingsSchema.shape[key].safeParse(source[key]);
      if (!parsed.success) {
        warnFallback(parsed.error, "Stored reputation setting no longer fits its schema; default used", { field: key });
        return [key, DEFAULT_REPUTATION_SETTINGS[key]];
      }
      return [key, parsed.data];
    }),
  ) as ReputationSettings;
}
