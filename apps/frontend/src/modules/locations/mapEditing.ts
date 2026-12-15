/**
 * Where places are drawn on a view (atlas: on the map of the place they lie in; board: beside their
 * siblings) and what a game master changed there before saving. Positions are shares of the
 * picture (0..1). Stored positions come with their version; a place never on the view has none, a
 * place taken off it keeps its row (listed in `removed`) and so its version.
 */
import type { LocationListItem, LocationPositions, SaveLocationPositionsBody } from "./api";

export type Point = { x: number; y: number };
export type StoredPositions = {
  /** Places on the view. */
  at: Map<string, Point>;
  /** The version of every place that has a row on the view, on it or taken off. */
  versions: Map<string, number>;
};
/** What was changed and not saved: a new point, or `null` for taken off the view. */
export type PositionDraft = Map<string, Point | null>;
/**
 * The version each place of the draft had when it was first moved (null: never on the view). Saving
 * sends these, so a place somebody else moved meanwhile is a 412, even after the page reloaded the
 * positions.
 */
export type DraftBases = Map<string, number | null>;

/** Puts a place's new point into the draft, noting the version it starts from the first time. */
export function setDraftPoint(stored: StoredPositions, draft: PositionDraft, bases: DraftBases, id: string, point: Point | null): void {
  if (!bases.has(id)) bases.set(id, stored.versions.get(id) ?? null);
  draft.set(id, point);
}

export function storedPositionsOf(answer: LocationPositions | undefined): StoredPositions {
  const at = new Map<string, Point>();
  const versions = new Map<string, number>();
  for (const row of answer?.data ?? []) {
    if (row.x !== null && row.y !== null) at.set(row.locationId, { x: row.x, y: row.y });
    versions.set(row.locationId, row.version);
  }
  for (const row of answer?.removed ?? []) versions.set(row.locationId, row.version);
  return { at, versions };
}

/** Where a place is shown now: its unsaved point if it has one, else the stored one. */
export function pointOf(stored: StoredPositions, draft: PositionDraft, id: string): Point | null {
  return draft.has(id) ? (draft.get(id) ?? null) : (stored.at.get(id) ?? null);
}

const same = (left: Point | null, right: Point | null) =>
  left === right || (left !== null && right !== null && left.x === right.x && left.y === right.y);

/** Keeps a point inside the picture, rounded to what anybody could tell apart. */
export function clampPoint(point: Point): Point {
  const fit = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;
  return { x: fit(point.x), y: fit(point.y) };
}

/** The planning board: a fixed surface (world units) with cards of a fixed size. */
export const BOARD_WORLD = { width: 1600, height: 1000 } as const;
export const BOARD_CARD = { width: 280, height: 170 } as const;

/** Keeps a card (its top left corner) wholly on the board. */
export function clampCard(point: Point): Point {
  const inner = clampPoint(point);
  const maxX = 1 - BOARD_CARD.width / BOARD_WORLD.width;
  const maxY = 1 - BOARD_CARD.height / BOARD_WORLD.height;
  return clampPoint({ x: Math.min(inner.x, maxX), y: Math.min(inner.y, maxY) });
}

/**
 * The request for what differs from the stored state, each with the version the draft started from
 * (`bases`; without one, the stored version: saving again after a conflict means overwriting).
 */
export function positionChangesOf(stored: StoredPositions, draft: PositionDraft, bases: DraftBases = new Map()): SaveLocationPositionsBody["positions"] {
  return [...draft.entries()]
    .filter(([id, point]) => !same(point, stored.at.get(id) ?? null))
    .map(([id, point]) => ({
      locationId: id,
      position: point,
      expectedVersion: bases.has(id) ? (bases.get(id) ?? null) : (stored.versions.get(id) ?? null),
    }));
}

/**
 * The place whose map is shown: the chosen one while the viewer reads it, else the first place at
 * the top that has places inside, else the first place at the top.
 */
export function mapContextOf(places: readonly LocationListItem[], chosen: string | null): LocationListItem | null {
  const found = chosen === null ? undefined : places.find((place) => place.id === chosen);
  if (found) return found;
  const top = places.filter((place) => place.parentId === null || !places.some((other) => other.id === place.parentId));
  return top.find((place) => places.some((other) => other.parentId === place.id)) ?? top[0] ?? null;
}

/** The places right inside one place (`null`: at the top), by name. */
export function placesInside(places: readonly LocationListItem[], parentId: string | null, compare: (left: string, right: string) => number) {
  return places.filter((place) => place.parentId === parentId).sort((left, right) => compare(left.name, right.name));
}
