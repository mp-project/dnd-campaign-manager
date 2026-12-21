import type { TableReference } from "../references";

/** One flag: a single content, or several of a kind together. */
export type Flag = { assetType: string; entries: TableReference[] };

/** One flag per kind of content, in the order the kinds first appear. */
export function flagsOf(references: readonly TableReference[]): Flag[] {
  const flags = new Map<string, Flag>();
  for (const entry of references) {
    const flag = flags.get(entry.assetType);
    if (flag) flag.entries.push(entry);
    else flags.set(entry.assetType, { assetType: entry.assetType, entries: [entry] });
  }
  return [...flags.values()];
}
