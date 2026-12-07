import type { BadgeTone } from "@/components/base/types";
import type { IconName } from "@/components/base/iconNames";

import type { LocationAccessibility, LocationCondition, LocationListItem, LocationType } from "./api";

/** The kinds of places in the order of their level (the backend's `LOCATION_TYPE_LEVELS`). */
export const LOCATION_TYPES = [
  "WORLD",
  "REGION",
  "CITY",
  "VILLAGE",
  "CAVE",
  "SITE",
  "BUILDING",
  "ROOM",
  "SUBAREA",
] as const satisfies readonly LocationType[];

/** Symbol and badge tone of each kind. */
export const LOCATION_TYPE_LOOK: Record<LocationType, { icon: IconName; tone: BadgeTone }> = {
  WORLD: { icon: "ui-globe", tone: "gold" },
  REGION: { icon: "ui-mountain", tone: "green" },
  CITY: { icon: "ui-building", tone: "blue" },
  VILLAGE: { icon: "ui-house", tone: "green" },
  CAVE: { icon: "ui-mountain", tone: "neutral" },
  SITE: { icon: "ui-pin", tone: "sand" },
  BUILDING: { icon: "ui-house", tone: "violet" },
  ROOM: { icon: "ui-door", tone: "neutral" },
  SUBAREA: { icon: "ui-stairs", tone: "neutral" },
};

export const LOCATION_ACCESSIBILITIES = ["OPEN", "RESTRICTED", "HIDDEN"] as const satisfies readonly LocationAccessibility[];

export const LOCATION_ACCESSIBILITY_LOOK: Record<LocationAccessibility, { icon: IconName; tone: BadgeTone }> = {
  OPEN: { icon: "ui-eye", tone: "ok" },
  RESTRICTED: { icon: "ui-lock", tone: "warn" },
  HIDDEN: { icon: "ui-eye-off", tone: "neutral" },
};

export const LOCATION_CONDITION_TONE: Record<LocationCondition, BadgeTone> = {
  INTACT: "ok",
  DAMAGED: "warn",
  DESTROYED: "danger",
};

/** A place in the tree: its depth below the top and whether it has places inside. */
export type LocationTreeRow<T extends Pick<LocationListItem, "id" | "parentId" | "name">> = T & {
  depth: number;
  hasChildren: boolean;
};

/**
 * The places as a tree in reading order: every place right after the one it lies in, siblings by
 * name. A place whose parent isn't in the list (not readable, archived, filtered) stands at the top.
 */
export function toTree<T extends Pick<LocationListItem, "id" | "parentId" | "name">>(
  places: readonly T[],
  compare: (left: string, right: string) => number = (left, right) => left.localeCompare(right),
): LocationTreeRow<T>[] {
  const ids = new Set(places.map((place) => place.id));
  const children = new Map<string | null, T[]>();
  for (const place of places) {
    const parent = place.parentId !== null && ids.has(place.parentId) ? place.parentId : null;
    children.set(parent, [...(children.get(parent) ?? []), place]);
  }
  const rows: LocationTreeRow<T>[] = [];
  const visit = (parent: string | null, depth: number) => {
    for (const place of [...(children.get(parent) ?? [])].sort((left, right) => compare(left.name, right.name))) {
      // The levels keep the hierarchy free of cycles; the bound only guards against broken data.
      if (depth > 10) return;
      const inside = children.get(place.id) ?? [];
      rows.push({ ...place, depth, hasChildren: inside.length > 0 });
      visit(place.id, depth + 1);
    }
  };
  visit(null, 0);
  return rows;
}

/**
 * The tree narrowed to matching places, keeping the places above each match so it still reads as a
 * tree (those only kept for context are marked).
 */
export function narrowTree<T extends Pick<LocationListItem, "id" | "parentId" | "name">>(
  places: readonly T[],
  matches: (place: T) => boolean,
): (T & { context: boolean })[] {
  const byId = new Map(places.map((place) => [place.id, place]));
  const kept = new Map<string, boolean>();
  for (const place of places) {
    if (!matches(place)) continue;
    kept.set(place.id, false);
    let parent = place.parentId ? byId.get(place.parentId) : undefined;
    while (parent && !kept.has(parent.id)) {
      kept.set(parent.id, true);
      parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    }
  }
  return places.filter((place) => kept.has(place.id)).map((place) => ({ ...place, context: kept.get(place.id) ?? false }));
}
