import type { Storyline, StorylineSectionSummary } from "./api";

/** The two canvases of a storyline, each with its own stored positions. */
export type CanvasView = "BOARD" | "FOCUS";
/** What is selected on the canvas: a scene (its id), a way (its key) or an act's band (its key). */
export type CanvasSelection = { kind: "scene"; id: string } | { kind: "way"; key: string } | { kind: "act"; key: string } | null;

/**
 * Room an act's band is given beyond its scenes, in places (columns to the right, rows below): set
 * by hand to make room before scenes are moved in. Only on the canvas, never stored.
 */
export type ActRoom = { columns: number; rows: number };
/** Extra room per act (band key); acts not named have none. */
export type ActRooms = ReadonlyMap<string, ActRoom>;
const NO_ROOM: ActRoom = { columns: 0, rows: 0 };

export type Point = { x: number; y: number };

/** The size of a scene card on the canvas (world units = pixels at 100 %). */
export const SCENE_CARD = { width: 280, height: 240 } as const;

/** Spacing of the generated layout per view; the focus shows one act with more room. */
const SPACING: Record<CanvasView, { column: number; row: number; act: number }> = {
  BOARD: { column: 80, row: 36, act: 140 },
  FOCUS: { column: 140, row: 60, act: 140 },
};

/** Room above the scenes of an act for its title, and around them. */
const BAND_HEAD = 64;
const BAND_PAD = 28;
/** The side scenes' lane: how far it lies below the act's other scenes, room for its label, its margin. */
const SIDE_GAP = 72;
const LANE_HEAD = 30;
const LANE_PAD = 14;
/** Room above the cards of a lane whose label goes below them. */
const LANE_TOP_TIGHT = 6;
/** How far neighbouring scenes of other acts lie beside the focused act. */
const NEIGHBOUR_GAP = 200;

/** Key of the band holding the scenes in no act (or in an act the storyline no longer has). */
export const LOOSE_ACT = "__ohne-akt";

type CanvasStoryline = Pick<Storyline, "acts" | "connections" | "sections" | "positions">;

/** The active scenes: archived ones don't lie on the canvas. */
export const activeSections = (storyline: Pick<Storyline, "sections">): StorylineSectionSummary[] =>
  storyline.sections.filter((section) => section.status !== "ARCHIVED");

/** The act a scene belongs to on the canvas: its own, or the band of scenes in no act. */
export function actKeyOf(storyline: Pick<Storyline, "acts">, section: Pick<StorylineSectionSummary, "actKey">): string {
  return section.actKey && storyline.acts.some((act) => act.key === section.actKey) ? section.actKey : LOOSE_ACT;
}

/** The acts in their order, the band of loose scenes last when there are any. */
export function canvasActKeys(storyline: Pick<Storyline, "acts" | "sections">): string[] {
  const keys = storyline.acts.map((act) => act.key);
  return activeSections(storyline).some((section) => actKeyOf(storyline, section) === LOOSE_ACT) ? [...keys, LOOSE_ACT] : keys;
}

/**
 * How far each scene lies along the story: the start (or, without one, every scene no way leads to)
 * at 0, every other scene one further than the furthest scene leading to it on a way without cycles.
 * Scenes only reached through a cycle (or not at all) start a new chain at 0.
 */
export function ranksOf(sections: readonly StorylineSectionSummary[], connections: CanvasStoryline["connections"]): Map<string, number> {
  const ids = new Set(sections.map((section) => section.id));
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, number>();
  for (const connection of connections) {
    if (!ids.has(connection.fromSectionId) || !ids.has(connection.toSectionId)) continue;
    outgoing.set(connection.fromSectionId, [...(outgoing.get(connection.fromSectionId) ?? []), connection.toSectionId]);
    incoming.set(connection.toSectionId, (incoming.get(connection.toSectionId) ?? 0) + 1);
  }

  // Ways back (closing a cycle) are left out: a depth-first walk from the roots marks them.
  const ordered = [...sections].sort(bySequence);
  const roots = ordered.filter((section) => section.kind === "START" || !incoming.has(section.id));
  const state = new Map<string, "open" | "done">();
  const forward = new Map<string, string[]>();
  const walk = (start: string) => {
    const stack: { id: string; next: number }[] = [{ id: start, next: 0 }];
    state.set(start, "open");
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const targets = outgoing.get(top.id) ?? [];
      if (top.next >= targets.length) {
        state.set(top.id, "done");
        stack.pop();
        continue;
      }
      const target = targets[top.next++]!;
      if (state.get(target) === "open") continue;
      forward.set(top.id, [...(forward.get(top.id) ?? []), target]);
      if (!state.has(target)) {
        state.set(target, "open");
        stack.push({ id: target, next: 0 });
      }
    }
  };
  for (const root of roots) if (!state.has(root.id)) walk(root.id);
  // What only a cycle leads to starts where it is first met.
  for (const section of ordered) if (!state.has(section.id)) walk(section.id);

  // Longest way from a root along the remaining ways, in topological order.
  const remaining = new Map<string, number>(ordered.map((section) => [section.id, 0]));
  for (const targets of forward.values()) for (const target of targets) remaining.set(target, (remaining.get(target) ?? 0) + 1);
  const ranks = new Map<string, number>(ordered.map((section) => [section.id, 0]));
  const queue = ordered.filter((section) => remaining.get(section.id) === 0).map((section) => section.id);
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const target of forward.get(id) ?? []) {
      ranks.set(target, Math.max(ranks.get(target) ?? 0, (ranks.get(id) ?? 0) + 1));
      const left = (remaining.get(target) ?? 1) - 1;
      remaining.set(target, left);
      if (left === 0) queue.push(target);
    }
  }
  return ranks;
}

const KIND_ORDER = { START: 0, SCENE: 1, END: 2, SIDE: 3 } as const;
const bySequence = (left: StorylineSectionSummary, right: StorylineSectionSummary) =>
  KIND_ORDER[left.kind] - KIND_ORDER[right.kind] || left.name.localeCompare(right.name) || left.id.localeCompare(right.id);

/**
 * Where the scenes lie when nobody placed them: acts as columns from left to right, inside an act
 * the scenes in columns along the ways (start left, ends in the act's last column), each column's
 * scenes stacked in the order of the scenes leading to them; side scenes, on no way, in a row of
 * their own below (their lane). Deterministic: the same storyline gives
 * the same layout, so scenes nobody moved stay where they are.
 */
export function generatedLayout(storyline: CanvasStoryline, view: CanvasView, actKeys = canvasActKeys(storyline)): Map<string, Point> {
  const spacing = SPACING[view];
  const sections = activeSections(storyline);
  const ranks = ranksOf(sections, storyline.connections);
  const predecessors = new Map<string, string[]>();
  for (const connection of storyline.connections) {
    predecessors.set(connection.toSectionId, [...(predecessors.get(connection.toSectionId) ?? []), connection.fromSectionId]);
  }

  const layout = new Map<string, Point>();
  let left = 0;
  for (const actKey of actKeys) {
    const inAct = sections.filter((section) => actKeyOf(storyline, section) === actKey).sort(bySequence);
    const scenes = inAct.filter((section) => section.kind !== "END" && section.kind !== "SIDE");
    const sides = inAct.filter((section) => section.kind === "SIDE");
    const ends = inAct.filter((section) => section.kind === "END");
    const sceneRanks = [...new Set(scenes.map((section) => ranks.get(section.id) ?? 0))].sort((a, b) => a - b);
    const columns: StorylineSectionSummary[][] = sceneRanks.map((rank) => scenes.filter((section) => (ranks.get(section.id) ?? 0) === rank));
    if (ends.length > 0) columns.push(ends);

    columns.forEach((column, index) => {
      const rowOf = (section: StorylineSectionSummary) => {
        const rows = (predecessors.get(section.id) ?? []).map((id) => layout.get(id)?.y).filter((y): y is number => y !== undefined);
        return rows.length > 0 ? rows.reduce((sum, y) => sum + y, 0) / rows.length : Number.POSITIVE_INFINITY;
      };
      const ordered = [...column].sort((a, b) => rowOf(a) - rowOf(b) || bySequence(a, b));
      ordered.forEach((section, row) => {
        layout.set(section.id, {
          x: left + BAND_PAD + index * (SCENE_CARD.width + spacing.column),
          y: BAND_HEAD + row * (SCENE_CARD.height + spacing.row),
        });
      });
    });

    const tallest = Math.max(0, ...columns.map((column) => column.length));
    const laneTop = BAND_HEAD + tallest * (SCENE_CARD.height + spacing.row) + (tallest > 0 ? SIDE_GAP : 0);
    sides.forEach((section, index) => {
      layout.set(section.id, { x: left + BAND_PAD + index * (SCENE_CARD.width + spacing.column), y: laneTop });
    });

    const across = Math.max(columns.length, sides.length);
    const width = Math.max(1, across) * SCENE_CARD.width + Math.max(0, across - 1) * spacing.column;
    left += width + 2 * BAND_PAD + spacing.act;
  }
  return layout;
}

/** Stored positions of one view by scene. */
function storedPositions(storyline: Pick<Storyline, "positions">, view: CanvasView): Map<string, Point> {
  return new Map(storyline.positions[view].map((position) => [position.sectionId, { x: position.x, y: position.y }]));
}

type CanvasScene = {
  section: StorylineSectionSummary;
  position: Point;
  /** A scene of another act shown beside the focused act: dimmed, not movable. */
  neighbour: boolean;
};

export type ActBand = {
  key: string;
  /** Null for the band of scenes in no act. */
  title: string | null;
  summary: string | null;
  position: Point;
  width: number;
  height: number;
  /** An act without scenes yet. */
  empty: boolean;
  /** How far the act was shifted right so it doesn't overlap the acts before it (board). */
  shift: number;
  /**
   * Where a place for one more scene lies, relative to the band: right of its scenes (`room.x`)
   * and below them (`room.y`); only part of the band while targets are tapped (`withRoom`).
   */
  room: Point;
  /** The dashed lane around the act's side scenes, relative to the band; null without any. */
  sideLane: { x: number; y: number; width: number; height: number; labelBelow: boolean } | null;
};

export type CanvasLayout = { scenes: CanvasScene[]; bands: ActBand[] };

/** One place for a scene beside another (card and spacing), across and down. */
export const stepOf = (view: CanvasView) => ({ x: SCENE_CARD.width + SPACING[view].column, y: SCENE_CARD.height + SPACING[view].row });

/**
 * Scenes of one act lying on each other (stored with another card size, or placed by two people at
 * once) are set apart for the view, nothing stored: in reading order (rows from the top, then from
 * the left) each scene that overlaps one placed before it moves right in its row, one place at a
 * time, until it is free.
 */
function apart<T extends { position: Point }>(scenes: T[], view: CanvasView): T[] {
  const step = stepOf(view).x;
  const placed: Point[] = [];
  const overlaps = (point: Point) =>
    placed.filter((other) => Math.abs(other.x - point.x) < SCENE_CARD.width && Math.abs(other.y - point.y) < SCENE_CARD.height);
  const order = [...scenes].sort((left, right) => left.position.y - right.position.y || left.position.x - right.position.x);
  for (const scene of order) {
    let point = scene.position;
    for (let hits = overlaps(point); hits.length > 0; hits = overlaps(point)) {
      point = { x: Math.max(...hits.map((hit) => hit.x)) + step, y: point.y };
    }
    scene.position = point;
    placed.push(point);
  }
  return scenes;
}

/** Where every shown scene lies: its stored position, else the generated one. */
function placed(ids: readonly string[], stored: Map<string, Point>, generated: Map<string, Point>): Map<string, Point> {
  return new Map(ids.map((id) => [id, stored.get(id) ?? generated.get(id) ?? { x: 0, y: 0 }]));
}

/**
 * The band around the scenes of an act (or a placeholder with one place where an empty act's
 * column is), plus the act's extra room (`extra`); `withRoom` adds a free column right of the
 * scenes and a free row below them.
 */
function bandOf(
  storyline: CanvasStoryline,
  key: string,
  points: Point[],
  fallback: Point,
  view: CanvasView,
  withRoom = false,
  extra: ActRoom = NO_ROOM,
): ActBand {
  const act = storyline.acts.find((entry) => entry.key === key) ?? null;
  const head = { key, title: act?.title ?? null, summary: act?.summary ?? null };
  const places = stepOf(view);
  const step = { x: ((withRoom ? 1 : 0) + extra.columns) * places.x, y: ((withRoom ? 1 : 0) + extra.rows) * places.y };
  if (points.length === 0) {
    const width = SCENE_CARD.width + 2 * BAND_PAD + extra.columns * places.x;
    const height = BAND_HEAD + SCENE_CARD.height + BAND_PAD + extra.rows * places.y;
    return { ...head, position: { x: fallback.x, y: 0 }, width, height, empty: true, shift: 0, room: { x: BAND_PAD, y: BAND_HEAD }, sideLane: null };
  }
  const minX = Math.min(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxX = Math.max(...points.map((point) => point.x)) + SCENE_CARD.width;
  const maxY = Math.max(...points.map((point) => point.y)) + SCENE_CARD.height;
  return {
    ...head,
    position: { x: minX - BAND_PAD, y: minY - BAND_HEAD },
    width: maxX - minX + 2 * BAND_PAD + step.x,
    height: maxY - minY + BAND_HEAD + BAND_PAD + step.y,
    empty: false,
    shift: 0,
    sideLane: null,
    room: { x: maxX - minX + BAND_PAD + SPACING[view].column / 2, y: maxY - minY + BAND_HEAD + SPACING[view].row / 2 },
  };
}

/**
 * Where a dragged scene lands in `band`, its card at `card`, among the act's other scenes (`others`):
 * where it is, snapped, while that is free space among the scenes; else (on another card, or beyond
 * the scenes) the nearest free place of the act's grid of places, which reaches one place right of
 * and below its scenes. So an act grows only by a whole place, and only when the card is there; an
 * empty act has its one place. With `grid` it always takes the nearest free place of that grid.
 */
export function landingAmong(band: ActBand, others: readonly Point[], card: Point, view: CanvasView, grid = false): Point {
  if (band.empty) return { x: band.position.x + band.room.x, y: band.position.y + band.room.y };
  const step = stepOf(view);
  const left = band.position.x + BAND_PAD;
  const top = band.position.y + BAND_HEAD;
  const right = band.position.x + band.width - BAND_PAD;
  const bottom = band.position.y + band.height - BAND_PAD;
  const free = (point: Point) =>
    others.every((other) => Math.abs(other.x - point.x) >= SCENE_CARD.width || Math.abs(other.y - point.y) >= SCENE_CARD.height);
  const inside = { x: Math.min(Math.max(card.x, left), right - SCENE_CARD.width), y: Math.min(Math.max(card.y, top), bottom - SCENE_CARD.height) };
  const within = inside.x === card.x && inside.y === card.y;
  if (!grid && within && free(inside)) return inside;
  const columns = Math.floor((right - left - SCENE_CARD.width) / step.x) + 1;
  const rows = Math.floor((bottom - top - SCENE_CARD.height) / step.y) + 1;
  let best: Point | null = null;
  // Rows count more than columns: pointing past the end of a row means its end, not a new row below.
  const distance = (point: Point) => Math.hypot(point.x - card.x, 2 * (point.y - card.y));
  for (let column = 0; column <= columns; column += 1) {
    for (let row = 0; row <= rows; row += 1) {
      const place = { x: left + column * step.x, y: top + row * step.y };
      if (free(place) && (!best || distance(place) < distance(best))) best = place;
    }
  }
  return best ?? inside;
}

/** Each band's lane around the side scenes of its act (as they are shown), relative to the band. */
function withSideLanes(storyline: CanvasStoryline, layout: CanvasLayout): CanvasLayout {
  for (const band of layout.bands) {
    const sides = layout.scenes.filter(
      (scene) => !scene.neighbour && scene.section.kind === "SIDE" && actKeyOf(storyline, scene.section) === band.key,
    );
    if (sides.length === 0) continue;
    const minX = Math.min(...sides.map((scene) => scene.position.x));
    const minY = Math.min(...sides.map((scene) => scene.position.y));
    const maxX = Math.max(...sides.map((scene) => scene.position.x)) + SCENE_CARD.width;
    const maxY = Math.max(...sides.map((scene) => scene.position.y)) + SCENE_CARD.height;
    // A side scene in the act's top row leaves no room for the label above it (the act's title is
    // there): the lane then hugs the cards at the top and carries its label below them.
    const below = minY - LANE_HEAD < band.position.y + BAND_HEAD;
    const top = below ? minY - LANE_TOP_TIGHT : minY - LANE_HEAD;
    band.sideLane = {
      x: minX - LANE_PAD - band.position.x,
      y: top - band.position.y,
      width: maxX - minX + 2 * LANE_PAD,
      height: maxY - top + (below ? LANE_HEAD : LANE_PAD),
      labelBelow: below,
    };
  }
  return layout;
}

/** The whole storyline: every active scene, every act as a band around its scenes. */
export type BoardOptions = {
  /**
   * Places an act's band keeps beside its scenes, in the act's own room (unshifted): the old place
   * of a scene being dragged, so its act doesn't shrink before it is let go.
   */
  hold?: ReadonlyMap<string, readonly Point[]>;
  /** Room for one more column and row in every act (targets to tap). */
  withRoom?: boolean;
  /** Extra room acts were given by hand. */
  rooms?: ActRooms;
};

export function boardLayout(storyline: CanvasStoryline, { hold, withRoom = false, rooms }: BoardOptions = {}): CanvasLayout {
  const actKeys = canvasActKeys(storyline);
  const sections = activeSections(storyline);
  const generated = generatedLayout(storyline, "BOARD", actKeys);
  const positions = placed(sections.map((section) => section.id), storedPositions(storyline, "BOARD"), generated);
  const scenes = sections.map((section) => ({ section, position: positions.get(section.id) ?? { x: 0, y: 0 }, neighbour: false }));

  // Acts lie from left to right in their order and never overlap: an act whose scenes reach into
  // the room of the acts before it is shifted right as a whole (stored places count from there, so
  // a saved arrangement shows unshifted). An empty act takes the next free column.
  let column = 0;
  const bands = actKeys.map((key) => {
    const own = apart(
      scenes.filter((scene) => actKeyOf(storyline, scene.section) === key),
      "BOARD",
    );
    const points = [...own.map((scene) => scene.position), ...(hold?.get(key) ?? [])];
    let band = bandOf(storyline, key, points, { x: column, y: 0 }, "BOARD", withRoom, rooms?.get(key));
    const shift = column - band.position.x;
    if (!band.empty && shift > 0) {
      for (const scene of own) scene.position = { x: scene.position.x + shift, y: scene.position.y };
      band = { ...band, position: { x: band.position.x + shift, y: band.position.y }, shift };
    }
    column = band.position.x + band.width + SPACING.BOARD.act;
    return band;
  });
  return withSideLanes(storyline, { scenes, bands });
}

/**
 * Every scene a view shows as the generated layout puts it, for "Nach Akten anordnen": the board's
 * scenes act by act, the focus only the act's own (its neighbours never keep places).
 */
export function arrangedPositions(storyline: CanvasStoryline, view: CanvasView, actKey: string | null): { sectionId: string; x: number; y: number }[] {
  const keys = view === "FOCUS" && actKey ? [actKey] : canvasActKeys(storyline);
  const generated = generatedLayout(storyline, view, keys);
  return activeSections(storyline)
    .filter((section) => keys.includes(actKeyOf(storyline, section)))
    .map((section) => ({ sectionId: section.id, ...(generated.get(section.id) ?? { x: 0, y: 0 }) }));
}

/**
 * One act: its scenes, and dimmed beside it the scenes of other acts a way leads from (left) or to
 * (right), so the act's entries and exits stay visible. Only the act's own scenes keep positions.
 */
export function focusLayout(storyline: CanvasStoryline, actKey: string, { hold, withRoom = false, rooms }: BoardOptions = {}): CanvasLayout {
  const sections = activeSections(storyline);
  const own = sections.filter((section) => actKeyOf(storyline, section) === actKey);
  const ownIds = new Set(own.map((section) => section.id));
  const generated = generatedLayout(storyline, "FOCUS", [actKey]);
  const positions = placed([...ownIds], storedPositions(storyline, "FOCUS"), generated);
  const scenes: CanvasScene[] = apart(
    own.map((section) => ({ section, position: positions.get(section.id) ?? { x: 0, y: 0 }, neighbour: false })),
    "FOCUS",
  );
  const points = [...scenes.map((scene) => scene.position), ...(hold?.get(actKey) ?? [])];
  const band = bandOf(storyline, actKey, points, { x: 0, y: 0 }, "FOCUS", withRoom, rooms?.get(actKey));

  const byId = new Map(sections.map((section) => [section.id, section]));
  const neighbours = (side: "from" | "to") => {
    const ids = storyline.connections
      .filter((connection) => (side === "from" ? ownIds.has(connection.toSectionId) && !ownIds.has(connection.fromSectionId) : ownIds.has(connection.fromSectionId) && !ownIds.has(connection.toSectionId)))
      .map((connection) => (side === "from" ? connection.fromSectionId : connection.toSectionId));
    return [...new Set(ids)].map((id) => byId.get(id)).filter((section): section is StorylineSectionSummary => !!section).sort(bySequence);
  };
  const top = band.position.y + BAND_HEAD;
  const stack = (list: StorylineSectionSummary[], x: number) =>
    list.forEach((section, index) => scenes.push({ section, position: { x, y: top + index * (SCENE_CARD.height + SPACING.FOCUS.row) }, neighbour: true }));
  stack(neighbours("from"), band.position.x - NEIGHBOUR_GAP - SCENE_CARD.width);
  stack(neighbours("to"), band.position.x + band.width + NEIGHBOUR_GAP);
  return withSideLanes(storyline, { scenes, bands: [band] });
}

/** The ways between scenes shown on the canvas. */
export function shownConnections(storyline: Pick<Storyline, "connections">, layout: CanvasLayout): Storyline["connections"] {
  const shown = new Set(layout.scenes.map((scene) => scene.section.id));
  const neighbour = new Set(layout.scenes.filter((scene) => scene.neighbour).map((scene) => scene.section.id));
  return storyline.connections.filter(
    (connection) =>
      shown.has(connection.fromSectionId) &&
      shown.has(connection.toSectionId) &&
      // Two neighbours of the focused act have their way in their own act.
      !(neighbour.has(connection.fromSectionId) && neighbour.has(connection.toSectionId)),
  );
}
