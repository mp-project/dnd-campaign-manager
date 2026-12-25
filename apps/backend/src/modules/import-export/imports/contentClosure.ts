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
  return withClosure(files, new Set([kind, ...(BELONGING[kind] ?? [])].flatMap((file) => files.get(file) ?? [])));
}

/**
 * The data files with these pieces of content (by id or asset id), what belongs to them (a class's
 * subclasses, a species' variants) and everything they name, directly or further on.
 */
export function withOnlyAssets<T extends Record<string, unknown>>(files: ReadonlyMap<string, T[]>, assetIds: readonly string[]): Map<string, T[]> {
  const wanted = new Set(assetIds);
  const seeds = new Set<T>();

  for (const [file, records] of files) {
    const chosen = records.filter((record) => wanted.has(record.id as string) || wanted.has(record.assetId as string));
    const ids = new Set(chosen.flatMap((record) => [record.id, record.assetId].filter((id): id is string => typeof id === "string")));

    for (const record of chosen) seeds.add(record);
    for (const belonging of BELONGING[file] ?? []) {
      for (const record of files.get(belonging) ?? []) if (names(record, ids)) seeds.add(record);
    }
  }
  return withClosure(files, seeds);
}

function names(value: unknown, ids: ReadonlySet<string>): boolean {
  if (typeof value === "string") return ids.has(value);
  return typeof value === "object" && value !== null && Object.values(value).some((inner) => names(inner, ids));
}

function withClosure<T extends Record<string, unknown>>(files: ReadonlyMap<string, T[]>, seeds: ReadonlySet<T>): Map<string, T[]> {
  const byId = new Map<string, T>();

  for (const records of files.values()) {
    for (const record of records) {
      for (const id of [record.id, record.assetId]) if (typeof id === "string") byId.set(id, record);
    }
  }
  const kept = new Set<T>(seeds);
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

/** A kind of the official content or chosen pieces of it (official ids); null for all of it. */
export type OfficialSelection = { kind: string | null; assetIds: readonly string[] | null };

/** The official content narrowed to a kind or to chosen pieces, with what they name; all of it without either. */
export function narrowOfficial<T extends Record<string, unknown>>(
  files: ReadonlyMap<string, T[]>,
  only: OfficialSelection,
): ReadonlyMap<string, T[]> {
  if (only.assetIds) return withOnlyAssets(files, only.assetIds);
  return only.kind ? withOnlyKind(files, only.kind) : files;
}
