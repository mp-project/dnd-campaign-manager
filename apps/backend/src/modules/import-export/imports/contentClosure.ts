/** Kinds that belong to another and come along with it, though they name it and not the other way round. */
const BELONGING: Readonly<Record<string, readonly string[]>> = { classes: ["subclasses"], species: ["species-variants"] };

/** Kinds of official content a campaign can take over on their own, each with a list in the app. */
export const OFFICIAL_CONTENT_KINDS = ["classes", "species", "backgrounds", "feats", "spells", "spell-lists", "items", "monsters"] as const;
export type OfficialContentKind = (typeof OFFICIAL_CONTENT_KINDS)[number];

/**
 * The data files with one kind of content and everything its entries name, directly or further on (a
 * class with its subclasses, features and spells), so nothing taken over points into the void.
 */
export function withOnlyKind<T extends Record<string, unknown>>(files: ReadonlyMap<string, T[]>, kind: string): Map<string, T[]> {
  const byId = new Map<string, T>();

  for (const records of files.values()) {
    for (const record of records) {
      for (const id of [record.id, record.assetId]) if (typeof id === "string") byId.set(id, record);
    }
  }
  const kept = new Set<T>([kind, ...(BELONGING[kind] ?? [])].flatMap((file) => files.get(file) ?? []));
  const open: unknown[] = [...kept];

  while (open.length > 0) {
    const value = open.pop();

    if (typeof value === "string") {
      const named = byId.get(value);

      if (named && !kept.has(named)) {
        kept.add(named);
        open.push(named);
      }
    } else if (typeof value === "object" && value !== null) {
      for (const inner of Object.values(value)) open.push(inner);
    }
  }

  return new Map([...files].map(([file, records]) => [file, records.filter((record) => kept.has(record))]));
}
