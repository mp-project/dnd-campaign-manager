import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";

/** The most characters a group is planned with. */
const PARTY_SIZE_MAX = 10;

/**
 * The group encounters are planned for (decision of 10.12.): how many characters of which level.
 * It stands in for the characters until they exist; an encounter may name its own group instead.
 */
export const PartySchema = z.strictObject({
  size: z.number().int().min(1).max(PARTY_SIZE_MAX),
  level: z.number().int().min(1).max(20),
});

export type Party = z.infer<typeof PartySchema>;

const DEFAULT_PARTY: Party = { size: 4, level: 1 };

/** The stored group with defaults for what was never stored; a broken value falls back. */
export function partyOf(stored: unknown): Party {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};

  return Object.fromEntries(
    (Object.keys(DEFAULT_PARTY) as Array<keyof Party>).map((key) => {
      if (source[key] === undefined) return [key, DEFAULT_PARTY[key]];
      const parsed = PartySchema.shape[key].safeParse(source[key]);
      if (!parsed.success) {
        warnFallback(parsed.error, "Stored party setting no longer fits its schema; default used", { field: key });
        return [key, DEFAULT_PARTY[key]];
      }
      return [key, parsed.data];
    }),
  ) as Party;
}
