/**
 * Helpers of editors whose forms hold numbers as typed text and lists of rows with keys (effects,
 * choices, grants of items, spells, feats …).
 */

/** A typed number, or null for an empty field (NaN for something that isn't one). */
export function numberOf(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  return trimmed === "" ? null : Number(trimmed);
}

/** A key not used by the rows yet: `<prefix>_<n>`. */
export function freeKey(prefix: string, rows: readonly { key: string }[]): string {
  const used = new Set(rows.map((row) => row.key));
  let index = rows.length + 1;
  while (used.has(`${prefix}_${index}`)) index += 1;
  return `${prefix}_${index}`;
}
