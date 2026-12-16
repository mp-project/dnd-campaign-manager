/**
 * How scenes are arranged on the storyline canvas, as pure rules shared by dragging and tapping:
 *
 * - the act a scene goes to is the band under the pointer (its own over empty space);
 * - letting it go on another scene inserts it there: it takes that place, and the scenes of that
 *   row from there on move one place right (a row: the act's scenes with their top at one height);
 * - on phones a scene is moved by tapping a target: another scene (insert there), the end of a row
 *   or a new row below an act;
 * - while dragging, a card snaps to its neighbours' columns and rows and to the usual distance
 *   beside them, and guide lines show what it lines up with;
 * - scenes and side scenes keep apart: a scene is inserted only among scenes, a side scene only
 *   among side scenes, and a scene never lands inside the side scenes' lane (`laneFill`).
 *
 * Every point is in the canvas' world coordinates as shown (shifts of acts included).
 */
import { type ActBand, type CanvasLayout, type CanvasView, type Point, SCENE_CARD, stepOf } from "./canvasLayout";

/** A scene of the act something is put into: its id, where it lies and whether it is a side scene. */
export type PlacedScene = { id: string; position: Point; side?: boolean };

/**
 * The places of the side scenes' lane (the grid of places from its first to its last card, gaps
 * included): taken for a scene that is no side scene, so it never lands among them.
 */
export function laneFill(scenes: readonly PlacedScene[], view: CanvasView): Point[] {
  const sides = scenes.filter((scene) => scene.side);
  if (sides.length === 0) return [];
  const step = stepOf(view);
  const left = Math.min(...sides.map((scene) => scene.position.x));
  const top = Math.min(...sides.map((scene) => scene.position.y));
  const right = Math.max(...sides.map((scene) => scene.position.x));
  const bottom = Math.max(...sides.map((scene) => scene.position.y));
  const places: Point[] = [];
  for (let y = top; y <= bottom + 1; y += step.y) for (let x = left; x <= right + 1; x += step.x) places.push({ x, y });
  return places;
}

/** What a scene (`side` or not) is put among, the act's scenes of the other kind, and what it may not land on. */
export function arrangeAmong(
  scenes: readonly PlacedScene[],
  side: boolean,
  view: CanvasView,
): { group: PlacedScene[]; others: PlacedScene[]; taken: Point[] } {
  return {
    group: scenes.filter((scene) => !!scene.side === side),
    others: scenes.filter((scene) => !!scene.side !== side),
    taken: [...scenes.map((scene) => scene.position), ...(side ? [] : laneFill(scenes, view))],
  };
}

/** Where a moved scene goes: the act (band key), its place, and the scenes making room. */
export type Placement = { target: string; place: Point; shifted: Map<string, Point> };

/** Scenes whose tops differ by less than this lie in one row. */
const ROW_TOLERANCE = SCENE_CARD.height / 2;

const contains = (origin: Point, width: number, height: number, point: Point) =>
  point.x >= origin.x && point.x <= origin.x + width && point.y >= origin.y && point.y <= origin.y + height;

/** How far a band is from a point (0 on it). */
const distanceTo = (band: ActBand, point: Point) => {
  const dx = Math.max(band.position.x - point.x, 0, point.x - (band.position.x + band.width));
  const dy = Math.max(band.position.y - point.y, 0, point.y - (band.position.y + band.height));
  return Math.hypot(dx, dy);
};

/**
 * The act a dragged scene goes to: the band nearest to the pointer (between two acts the middle of
 * the gap is the border), but the act it is going to now (`current`) until another band is nearer by
 * more than `hysteresis` (world units), so the choice doesn't flicker at the border.
 */
export function bandAt(bands: readonly ActBand[], pointer: Point, current: string, hysteresis = 0): string {
  let best: ActBand | undefined;
  for (const band of bands) if (!best || distanceTo(band, pointer) < distanceTo(best, pointer)) best = band;
  const now = bands.find((band) => band.key === current);
  if (!best) return current;
  if (now && distanceTo(now, pointer) <= distanceTo(best, pointer) + hysteresis) return current;
  return best.key;
}

/** The scene card under the pointer, if any. */
export function sceneAt(scenes: readonly PlacedScene[], pointer: Point): PlacedScene | undefined {
  return scenes.find((scene) => contains(scene.position, SCENE_CARD.width, SCENE_CARD.height, pointer));
}

/** Scenes whose lefts differ by less than this lie in one column. */
const COLUMN_TOLERANCE = SCENE_CARD.width / 2;

/** Where a scene let go on (or beside) another goes: before it in its row, after it, above it in its column, below it. */
export type InsertSide = "before" | "after" | "above" | "below";

/**
 * The side of a card a pointer on it means: its nearest edge (measured against the card's size, so a
 * wide card doesn't favour above and below).
 */
export function sideOn(at: PlacedScene, pointer: Point): InsertSide {
  const x = (pointer.x - at.position.x) / SCENE_CARD.width;
  const y = (pointer.y - at.position.y) / SCENE_CARD.height;
  const edges: [InsertSide, number][] = [
    ["before", x],
    ["after", 1 - x],
    ["above", y],
    ["below", 1 - y],
  ];
  return edges.reduce((best, edge) => (edge[1] < best[1] ? edge : best))[0];
}

/**
 * The card a pointer in a gap lies at: between two cards of a row with no room for a card between
 * them, or in the spacing just left of a row's first card (`before` the next card); between two cards
 * of a column with no room between, or in the spacing just above a column's first card (`above` the
 * lower one). A scene let go there is inserted like one let go at that edge of the card, instead of
 * looking for room elsewhere.
 */
export function gapAt(scenes: readonly PlacedScene[], pointer: Point, view: CanvasView): { at: PlacedScene; side: InsertSide } | undefined {
  const step = stepOf(view);
  for (const row of rowsOf(scenes)) {
    const top = Math.min(...row.map((scene) => scene.position.y));
    const bottom = Math.max(...row.map((scene) => scene.position.y)) + SCENE_CARD.height;
    if (pointer.y < top || pointer.y > bottom) continue;
    const index = row.findIndex((scene) => scene.position.x > pointer.x);
    if (index < 0) continue;
    const next = row[index]!;
    const before = row[index - 1];
    const inGap = before
      ? pointer.x >= before.position.x + SCENE_CARD.width && next.position.x - before.position.x < 2 * step.x
      : pointer.x >= next.position.x - (step.x - SCENE_CARD.width);
    if (inGap) return { at: next, side: "before" };
  }
  for (const column of columnsOf(scenes)) {
    const left = Math.min(...column.map((scene) => scene.position.x));
    const right = Math.max(...column.map((scene) => scene.position.x)) + SCENE_CARD.width;
    if (pointer.x < left || pointer.x > right) continue;
    const index = column.findIndex((scene) => scene.position.y > pointer.y);
    if (index < 0) continue;
    const next = column[index]!;
    const above = column[index - 1];
    const inGap = above
      ? pointer.y >= above.position.y + SCENE_CARD.height && next.position.y - above.position.y < 2 * step.y
      : pointer.y >= next.position.y - (step.y - SCENE_CARD.height);
    if (inGap) return { at: next, side: "above" };
  }
  return undefined;
}

/** The act's scenes grouped in rows (top to bottom), each row from left to right. */
export function rowsOf(scenes: readonly PlacedScene[]): PlacedScene[][] {
  const rows: PlacedScene[][] = [];
  for (const scene of [...scenes].sort((left, right) => left.position.y - right.position.y || left.position.x - right.position.x)) {
    const row = rows.find((entry) => Math.abs(entry[0]!.position.y - scene.position.y) < ROW_TOLERANCE);
    if (row) row.push(scene);
    else rows.push([scene]);
  }
  return rows.map((row) => row.sort((left, right) => left.position.x - right.position.x));
}

/** The act's scenes grouped in columns (left to right), each column from top to bottom. */
function columnsOf(scenes: readonly PlacedScene[]): PlacedScene[][] {
  const columns: PlacedScene[][] = [];
  for (const scene of [...scenes].sort((left, right) => left.position.x - right.position.x || left.position.y - right.position.y)) {
    const column = columns.find((entry) => Math.abs(entry[0]!.position.x - scene.position.x) < COLUMN_TOLERANCE);
    if (column) column.push(scene);
    else columns.push([scene]);
  }
  return columns.map((column) => column.sort((top, bottom) => top.position.y - bottom.position.y));
}

/**
 * A scene put at `side` of `at` (a scene of the act it goes to): before it, it takes its place and
 * the row moves on to the right; after it, it takes the next place right; above it, it takes its
 * place and the column moves down; below it, it takes the place below. Only cards in the way move,
 * one place each, up to the first gap. When that makes the group reach further down, the act's
 * scenes of the other kind below it (`others`: the side scenes' lane) move down as far, so no
 * card lands on them.
 */
export function insertAt(
  scenes: readonly PlacedScene[],
  at: PlacedScene,
  view: CanvasView,
  target: string,
  side: InsertSide = "before",
  others: readonly PlacedScene[] = [],
): Placement {
  const step = stepOf(view);
  const across = side === "before" || side === "after";
  const line = across
    ? (rowsOf(scenes).find((entry) => entry.some((scene) => scene.id === at.id)) ?? [at])
    : (columnsOf(scenes).find((entry) => entry.some((scene) => scene.id === at.id)) ?? [at]);
  const place =
    side === "after" ? { x: at.position.x + step.x, y: at.position.y } : side === "below" ? { x: at.position.x, y: at.position.y + step.y } : at.position;
  // Only what is in the way moves: from the new place on, each card the one before it now covers
  // moves one place on, up to the first gap.
  const ahead = line
    .filter((scene) => (across ? scene.position.x >= place.x - SCENE_CARD.width / 2 : scene.position.y >= place.y - SCENE_CARD.height / 2))
    .sort((left, right) => (across ? left.position.x - right.position.x : left.position.y - right.position.y));
  const shifted = new Map<string, Point>();
  let cover = place;
  for (const scene of ahead) {
    const covered = across ? scene.position.x < cover.x + SCENE_CARD.width : scene.position.y < cover.y + SCENE_CARD.height;
    if (!covered) break;
    const moved = across ? { x: cover.x + step.x, y: scene.position.y } : { x: scene.position.x, y: cover.y + step.y };
    shifted.set(scene.id, moved);
    cover = moved;
  }
  if (!across && scenes.length > 0 && others.length > 0) {
    const lowBefore = Math.max(...scenes.map((scene) => scene.position.y));
    const lowAfter = Math.max(place.y, ...scenes.map((scene) => shifted.get(scene.id)?.y ?? scene.position.y));
    const below = others.filter((scene) => scene.position.y > lowBefore);
    if (lowAfter > lowBefore) for (const scene of below) shifted.set(scene.id, { x: scene.position.x, y: scene.position.y + (lowAfter - lowBefore) });
  }
  return { target, place, shifted };
}

/** A place to tap on a phone while moving a scene: the end of a row, or a new row below an act. */
export type DropTarget = { key: string; act: string; kind: "end" | "row"; place: Point };

/**
 * The free places of every act a moved scene can be tapped to (the scene itself left out): after
 * the last scene of each row of its own kind (scenes or side scenes), and a new row below them (a
 * side scene's below everything, a scene's below the scenes, or below everything where the lane
 * lies there); an empty
 * act offers its one place (not the scene's own act when it is alone there).
 */
export function dropTargets(layout: CanvasLayout, view: CanvasView, movingId: string, actOf: (sectionId: string) => string): DropTarget[] {
  const step = stepOf(view);
  const side = layout.scenes.find((scene) => scene.section.id === movingId)?.section.kind === "SIDE";
  return layout.bands.flatMap((band) => {
    const scenes = layout.scenes
      .filter((scene) => !scene.neighbour && scene.section.id !== movingId && actOf(scene.section.id) === band.key)
      .map((scene) => ({ id: scene.section.id, position: scene.position, side: scene.section.kind === "SIDE" }));
    if (scenes.length === 0) {
      // Alone in its own act the scene already lies where this place would be.
      if (band.key === actOf(movingId)) return [];
      return [{ key: `${band.key}:row`, act: band.key, kind: "row" as const, place: { x: band.position.x + band.room.x, y: band.position.y + band.room.y } }];
    }
    const { group, taken } = arrangeAmong(scenes, side, view);
    const free = (place: Point) =>
      taken.every((other) => Math.abs(other.x - place.x) >= SCENE_CARD.width || Math.abs(other.y - place.y) >= SCENE_CARD.height);
    const ends = rowsOf(group).flatMap((row, index): DropTarget[] => {
      const last = row[row.length - 1]!;
      const place = { x: last.position.x + step.x, y: last.position.y };
      return free(place) ? [{ key: `${band.key}:end:${index}`, act: band.key, kind: "end", place }] : [];
    });
    const rowBelow = (among: readonly PlacedScene[]) => ({
      x: Math.min(...among.map((scene) => scene.position.x)),
      y: Math.max(...among.map((scene) => scene.position.y)) + step.y,
    });
    const own = side || group.length === 0 ? null : rowBelow(group);
    // Below the scenes lies the lane: a scene's new row goes below everything then.
    const place = own && free(own) ? own : rowBelow(scenes);
    return [...ends, { key: `${band.key}:row`, act: band.key, kind: "row" as const, place }];
  });
}

/** Lines a dragged card lines up with: vertical ones at an x, horizontal ones at a y (centres of cards). */
export type Guides = { x: number[]; y: number[] };

/**
 * A dragged card's place snapped to the scenes around it: the same column or row as one of them, or
 * the usual distance beside it, when within `threshold` (world units); else where it was dragged.
 */
export function snapOf(point: Point, others: readonly Point[], view: CanvasView, threshold: number): { point: Point; guides: Guides } {
  const step = stepOf(view);
  const nearest = (value: number, candidates: number[]) => {
    let best: number | null = null;
    for (const candidate of candidates) {
      if (Math.abs(candidate - value) <= threshold && (best === null || Math.abs(candidate - value) < Math.abs(best - value))) best = candidate;
    }
    return best;
  };
  const x = nearest(point.x, others.flatMap((other) => [other.x, other.x - step.x, other.x + step.x]));
  const y = nearest(point.y, others.flatMap((other) => [other.y, other.y - step.y, other.y + step.y]));
  const snapped = { x: x ?? point.x, y: y ?? point.y };
  return {
    point: snapped,
    guides: {
      // A column shared with another card, and a row shared with another card, as lines through their middles.
      x: others.some((other) => other.x === snapped.x) && x !== null ? [snapped.x + SCENE_CARD.width / 2] : [],
      y: others.some((other) => other.y === snapped.y) && y !== null ? [snapped.y + SCENE_CARD.height / 2] : [],
    },
  };
}

/** Moving a scene (`move`) or drawing a way from it (`way`) by tapping a target instead of dragging. */
export type CanvasTaps = { kind: "move" | "way"; id: string };
