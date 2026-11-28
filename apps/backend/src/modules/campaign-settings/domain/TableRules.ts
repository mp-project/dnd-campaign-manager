import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";

/** Safety tools a table can agree on; shown with their name and a short explanation. */
export const SAFETY_TOOLS = [
  "X_CARD",
  "OPEN_DOOR",
  "SCRIPT_CHANGE",
  "CHECK_IN",
  "STARS_AND_WISHES",
  "SESSION_ZERO",
] as const;

const entry = z.string().trim().min(1).max(200);

/**
 * The table rules of a campaign (decision A14): house rules as Markdown, lines (never in the game)
 * and veils (only off screen), the safety tools the table uses and further notes. Readable by
 * every member, written by the game master.
 */
export const TableRulesSchema = z.strictObject({
  houseRules: z.string().max(20_000),
  lines: z.array(entry).max(50),
  veils: z.array(entry).max(50),
  safetyTools: z
    .array(z.enum(SAFETY_TOOLS))
    .max(SAFETY_TOOLS.length)
    .refine((tools) => new Set(tools).size === tools.length, { message: "Each safety tool once" }),
  notes: z.string().max(4_000),
});

export type TableRules = z.infer<typeof TableRulesSchema>;

export const DEFAULT_TABLE_RULES: TableRules = {
  houseRules: "",
  lines: [],
  veils: [],
  safetyTools: [],
  notes: "",
};

/**
 * The stored rules with defaults for what was never stored; a stored part that no longer fits the
 * schema (a later, stricter rule) falls back to its default instead of breaking the page.
 */
export function tableRulesOf(stored: unknown): TableRules {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};

  return Object.fromEntries(
    (Object.keys(DEFAULT_TABLE_RULES) as Array<keyof TableRules>).map((key) => {
      if (source[key] === undefined) return [key, DEFAULT_TABLE_RULES[key]];
      const parsed = TableRulesSchema.shape[key].safeParse(source[key]);
      if (!parsed.success) {
        warnFallback(parsed.error, "Stored table rule no longer fits its schema; default used", { field: key });
        return [key, DEFAULT_TABLE_RULES[key]];
      }
      return [key, parsed.data];
    }),
  ) as TableRules;
}
