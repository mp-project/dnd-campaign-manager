/**
 * How scenes are arranged on the storyline canvas, as pure rules shared by dragging and tapping:
 *
 * - the act a scene goes to is the band under the pointer (its own over empty space);
 * - letting it go on another scene inserts it there: it takes that place, and the scenes of that
 *   row from there on move one place right (a row: the act's scenes with their top at one height);
 * - on phones a scene is moved by tapping a target: another scene (insert there), the end of a row
 *   or a new row below an act;
 * - while dragging, a card snaps to its neighbours' columns and rows and to the usual distance
 *   beside them, and guide lines show what it lines up with.
 *
 * Every point is in the canvas' world coordinates as shown (shifts of acts included).
 */
import { type ActBand, type CanvasLayout, type CanvasView, type Point, SCENE_CARD, stepOf } from "./canvasLayout";

/** A scene of the act something is put into: its id and where it lies. */
export type PlacedScene = { id: string; position: Point };

/** Where a moved scene goes: the act (band key), its place, and the scenes making room. */
export type Placement = { target: string; place: Point; shifted: Map<string, Point> };

/** Scenes whose tops differ by less than this lie in one row. */
const ROW_TOLERANCE = SCENE_CARD.height / 2;

const contains = (origin: Point, width: number, height: number, point: Point) =>
  point.x >= origin.x && point.x <= origin.x + width && point.y >= origin.y && point.y <= origin.y + height;

/** The act under the pointer: its own band while the pointer is on it, else the band it is on, else its own. */
export function bandAt(bands: readonly ActBand[], pointer: Point, ownKey: string): string {
  const own = bands.find((band) => band.key === ownKey);
  if (own && contains(own.position, own.width, own.height, pointer)) return ownKey;
  return bands.find((band) => contains(band.position, band.width, band.height, pointer))?.key ?? ownKey;
}

/** The scene card under the pointer, if any. */
export function sceneAt(scenes: readonly PlacedScene[], pointer: Point): PlacedScene | undefined {
  return scenes.find((scene) => contains(scene.position, SCENE_CARD.width, SCENE_CARD.height, pointer));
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

/**
 * A scene put on `at` (a scene of the act it goes to): it takes that place, and the scenes of that
 * row from there on move one place right.
 */
export function insertAt(scenes: readonly PlacedScene[], at: PlacedScene, view: CanvasView, target: string): Placement {
  const step = stepOf(view).x;
  const row = rowsOf(scenes).find((entry) => entry.some((scene) => scene.id === at.id)) ?? [at];
  const shifted = new Map(row.filter((scene) => scene.position.x >= at.position.x).map((scene) => [scene.id, { x: scene.position.x + step, y: scene.position.y }]));
  return { target, place: at.position, shifted };
}

/** A place to tap on a phone while moving a scene: the end of a row, or a new row below an act. */
export type DropTarget = { key: string; act: string; kind: "end" | "row"; place: Point };

/**
 * The free places of every act a moved scene can be tapped to (the scene itself left out): after
 * the last scene of each row, and a new row below the act; an empty act offers its one place (not
 * the scene's own act when it is alone there).
 */
export function dropTargets(layout: CanvasLayout, view: CanvasView, movingId: string, actOf: (sectionId: string) => string): DropTarget[] {
  const step = stepOf(view);
  return layout.bands.flatMap((band) => {
    const scenes = layout.scenes
      .filter((scene) => !scene.neighbour && scene.section.id !== movingId && actOf(scene.section.id) === band.key)
      .map((scene) => ({ id: scene.section.id, position: scene.position }));
    if (scenes.length === 0) {
      // Alone in its own act the scene already lies where this place would be.
      if (band.key === actOf(movingId)) return [];
      return [{ key: `${band.key}:row`, act: band.key, kind: "row" as const, place: { x: band.position.x + band.room.x, y: band.position.y + band.room.y } }];
    }
    const rows = rowsOf(scenes);
    const ends = rows.map((row, index): DropTarget => {
      const last = row[row.length - 1]!;
      return { key: `${band.key}:end:${index}`, act: band.key, kind: "end", place: { x: last.position.x + step.x, y: last.position.y } };
    });
    const left = Math.min(...scenes.map((scene) => scene.position.x));
    const bottom = Math.max(...scenes.map((scene) => scene.position.y));
    return [...ends, { key: `${band.key}:row`, act: band.key, kind: "row", place: { x: left, y: bottom + step.y } }];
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
