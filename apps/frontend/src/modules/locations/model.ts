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
  "DISTRICT",
  "BUILDING",
  "ROOM",
  "SUBAREA",
] as const satisfies readonly LocationType[];

/** Level of each kind (the backend's `LOCATION_TYPE_LEVELS`); a place lies only in one of a lower level, or a site in a district. */
export const LOCATION_TYPE_LEVELS: Record<LocationType, number> = {
  WORLD: 1,
  REGION: 2,
  CITY: 3,
  VILLAGE: 3,
  CAVE: 3,
  SITE: 3,
  DISTRICT: 4,
  BUILDING: 5,
  ROOM: 6,
  SUBAREA: 6,
};

/** The deepest level; nothing lies inside places of it. */
export const MAX_LEVEL = 6;

/** Whether a place of kind `child` may lie in one of kind `parent` (the backend's `fitsIn`). */
export const fitsIn = (child: LocationType, parent: LocationType) =>
  LOCATION_TYPE_LEVELS[parent] < LOCATION_TYPE_LEVELS[child] || (child === "SITE" && parent === "DISTRICT");

/** Deeper than any hierarchy people build; only guards against a circle in broken data. */
const MAX_DEPTH = 100;

/** The place and every place inside it, which it can't be moved into. */
export function withInside(places: readonly Pick<LocationListItem, "id" | "parentId">[], placeId: string): Set<string> {
  const inside = new Set([placeId]);
  for (let before = 0; before !== inside.size; ) {
    before = inside.size;
    for (const place of places) if (place.parentId && inside.has(place.parentId)) inside.add(place.id);
  }
  return inside;
}

/** Symbol and badge tone of each kind. */
export const LOCATION_TYPE_LOOK: Record<LocationType, { icon: IconName; tone: BadgeTone }> = {
  WORLD: { icon: "ui-globe", tone: "gold" },
  REGION: { icon: "ui-mountain", tone: "green" },
  CITY: { icon: "ui-building", tone: "blue" },
  VILLAGE: { icon: "ui-house", tone: "green" },
  CAVE: { icon: "ui-mountain", tone: "neutral" },
  SITE: { icon: "ui-pin", tone: "sand" },
  DISTRICT: { icon: "ui-grid", tone: "blue" },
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

export const LOCATION_CONDITIONS = ["INTACT", "DAMAGED", "DESTROYED"] as const satisfies readonly LocationCondition[];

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
      if (depth > MAX_DEPTH) return;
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

export const WAY_KINDS = ["TRADE_ROAD", "FOREST_PATH", "COAST_ROAD", "PATH", "SEA_ROUTE", "SECRET_PASSAGE"] as const;
export const TRAVEL_MODES = ["FOOT", "MOUNT", "CART", "SHIP"] as const;
export const DANGERS = ["LOW", "MEDIUM", "HIGH"] as const;
