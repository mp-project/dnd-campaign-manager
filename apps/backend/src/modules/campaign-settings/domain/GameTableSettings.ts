import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";

/**
 * How the game table shows the running session to game master and editors: `BOOK` an open book whose
 * pages are turned, `SCROLL` one sheet to scroll. Phones always show the stacked view.
 */
export const GameTableSettingsSchema = z.strictObject({
  view: z.enum(["BOOK", "SCROLL"]),
});

export type GameTableSettings = z.infer<typeof GameTableSettingsSchema>;

const DEFAULT_GAME_TABLE_SETTINGS: GameTableSettings = { view: "BOOK" };

/** The stored choice, the book without one; a broken value falls back. */
export function gameTableSettingsOf(stored: unknown): GameTableSettings {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};
  if (source.view === undefined) return DEFAULT_GAME_TABLE_SETTINGS;
  const parsed = GameTableSettingsSchema.shape.view.safeParse(source.view);

  if (!parsed.success) {
    warnFallback(parsed.error, "Stored game table view no longer fits its schema; default used", { field: "view" });
    return DEFAULT_GAME_TABLE_SETTINGS;
  }

  return { view: parsed.data };
}
