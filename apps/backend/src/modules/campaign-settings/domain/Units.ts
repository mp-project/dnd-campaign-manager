import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";

/**
 * Units the campaign shows distances and weights in: content always stores feet and pounds as the
 * rules print them; with `METRES` or `KILOGRAMS` the app shows and takes those (5 feet = 1.5 m,
 * 1 pound = 0.5 kg) and converts before saving. Chosen by the game master, read by every member.
 */
export const UnitsSchema = z.strictObject({
  distance: z.enum(["FEET", "METRES"]),
  weight: z.enum(["POUNDS", "KILOGRAMS"]),
});

export type Units = z.infer<typeof UnitsSchema>;

const DEFAULT_UNITS: Units = { distance: "FEET", weight: "POUNDS" };

/** The stored units with defaults for what was never stored; a broken value falls back. */
export function unitsOf(stored: unknown): Units {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};

  return Object.fromEntries(
    (Object.keys(DEFAULT_UNITS) as Array<keyof Units>).map((key) => {
      if (source[key] === undefined) return [key, DEFAULT_UNITS[key]];
      const parsed = UnitsSchema.shape[key].safeParse(source[key]);
      if (!parsed.success) {
        warnFallback(parsed.error, "Stored unit no longer fits its schema; default used", { field: key });
        return [key, DEFAULT_UNITS[key]];
      }
      return [key, parsed.data];
    }),
  ) as Units;
}
