import { describe, expect, it } from "vitest";

import { arrangeAmong, bandAt, dropTargets, gapAt, insertAt, laneFill, rowsOf, sceneAt, sideOn, snapOf } from "@/modules/storylines/canvasArrange";
import { type ActBand, type CanvasLayout, SCENE_CARD, stepOf } from "@/modules/storylines/canvasLayout";

const step = stepOf("BOARD");
const band = (key: string, x: number, width = 3 * step.x): ActBand => ({
  key,
  title: key,
  summary: null,
  position: { x, y: 0 },
  width,
  height: 3 * step.y,
  empty: false,
  shift: 0,
  room: { x: width - step.x, y: 2 * step.y },
  sideLane: null,
});
const placed = (id: string, column: number, row: number) => ({ id, position: { x: column * step.x, y: row * step.y } });

describe("the act a dragged scene goes to", () => {
  const bands = [band("a1", 0), band("a2", 4 * step.x)];

  it("is the band nearest to the pointer, the middle of a gap the border", () => {
    expect(bandAt(bands, { x: 10, y: 10 }, "a2")).toBe("a1");
    expect(bandAt(bands, { x: 4 * step.x + 10, y: 10 }, "a1")).toBe("a2");
    expect(bandAt(bands, { x: 3.2 * step.x, y: 10 }, "a2")).toBe("a1");
    expect(bandAt(bands, { x: 3.8 * step.x, y: 10 }, "a1")).toBe("a2");
    expect(bandAt(bands, { x: 3.5 * step.x, y: 10 }, "a2")).toBe("a2");
  });

  it("keeps the act it goes to until another is clearly nearer", () => {
    expect(bandAt(bands, { x: 3.6 * step.x, y: 10 }, "a1", 0.3 * step.x)).toBe("a1");
    expect(bandAt(bands, { x: 3.9 * step.x, y: 10 }, "a1", 0.3 * step.x)).toBe("a2");
  });
});

describe("rows and inserting", () => {
  const scenes = [placed("a", 0, 0), placed("b", 1, 0), placed("c", 2, 0), placed("d", 0, 1)];

  it("groups the act's scenes in rows from left to right", () => {
    expect(rowsOf(scenes).map((row) => row.map((scene) => scene.id))).toEqual([["a", "b", "c"], ["d"]]);
  });

  it("finds the card under the pointer", () => {
    expect(sceneAt(scenes, { x: step.x + 5, y: 5 })?.id).toBe("b");
    expect(sceneAt(scenes, { x: step.x - 5, y: 5 })).toBeUndefined();
  });

  it("puts a scene on another one's place and moves the rest of that row on", () => {
    const placement = insertAt(scenes, scenes[1]!, "BOARD", "a1");

    expect(placement.place).toEqual({ x: step.x, y: 0 });
    expect(Object.fromEntries(placement.shifted)).toEqual({ b: { x: 2 * step.x, y: 0 }, c: { x: 3 * step.x, y: 0 } });
  });
});

describe("the side of a card a scene goes to", () => {
  const step = stepOf("BOARD");
  const card = { id: "a", position: { x: 0, y: 0 } };

  it("is the nearest edge of the card", () => {
    expect(sideOn(card, { x: 20, y: SCENE_CARD.height / 2 })).toBe("before");
    expect(sideOn(card, { x: SCENE_CARD.width - 20, y: SCENE_CARD.height / 2 })).toBe("after");
    expect(sideOn(card, { x: SCENE_CARD.width / 2, y: 15 })).toBe("above");
    expect(sideOn(card, { x: SCENE_CARD.width / 2, y: SCENE_CARD.height - 15 })).toBe("below");
  });

  it("above a card moves its column down, only as far as cards are in the way", () => {
    const scenes = [card, { id: "d", position: { x: 0, y: step.y } }, { id: "e", position: { x: 0, y: 3 * step.y } }, { id: "b", position: { x: step.x, y: 0 } }];
    const placement = insertAt(scenes, card, "BOARD", "a1", "above");

    expect(placement.place).toEqual({ x: 0, y: 0 });
    expect(Object.fromEntries(placement.shifted)).toEqual({ a: { x: 0, y: step.y }, d: { x: 0, y: 2 * step.y } });
  });

  it("moves the side scenes' lane down when the column grows towards it", () => {
    const column = [card, { id: "d", position: { x: 0, y: step.y } }];
    const lane = [{ id: "s", position: { x: 0, y: 2 * step.y + 72 }, side: true }];

    expect(Object.fromEntries(insertAt(column, column[1]!, "BOARD", "a1", "below", lane).shifted)).toEqual({ s: { x: 0, y: 3 * step.y + 72 } });
    expect(Object.fromEntries(insertAt(column, card, "BOARD", "a1", "above", lane).shifted)).toMatchObject({ s: { x: 0, y: 3 * step.y + 72 } });
    // A row growing to the right leaves it alone.
    expect(insertAt(column, card, "BOARD", "a1", "after", lane).shifted.has("s")).toBe(false);
  });

  it("after or below a card takes the next place, moving only what lies there", () => {
    const scenes = [card, { id: "b", position: { x: step.x, y: 0 } }];

    expect(insertAt(scenes, card, "BOARD", "a1", "after")).toEqual({ target: "a1", place: { x: step.x, y: 0 }, shifted: new Map([["b", { x: 2 * step.x, y: 0 }]]) });
    expect(insertAt(scenes, card, "BOARD", "a1", "below")).toEqual({ target: "a1", place: { x: 0, y: step.y }, shifted: new Map() });
  });
});

describe("letting go in the gap of a row", () => {
  const step = stepOf("BOARD");
  const row = [
    { id: "a", position: { x: 0, y: 0 } },
    { id: "b", position: { x: step.x, y: 0 } },
    { id: "c", position: { x: 4 * step.x, y: 0 } },
  ];

  it("lies before the next card where no card fits between", () => {
    const gap = { x: SCENE_CARD.width + 10, y: 50 };
    expect(gapAt(row, gap, "BOARD")).toEqual({ at: row[1], side: "before" });
    // Just left of the row's first card, too.
    expect(gapAt(row, { x: -10, y: 50 }, "BOARD")).toEqual({ at: row[0], side: "before" });
  });

  it("lies above the lower card where no card fits between in a column", () => {
    const column = [row[0]!, { id: "d", position: { x: 0, y: step.y } }];
    expect(gapAt(column, { x: 50, y: SCENE_CARD.height + 10 }, "BOARD")).toEqual({ at: column[1], side: "above" });
  });

  it("leaves free room, other rows and the end of a row alone", () => {
    expect(gapAt(row, { x: 2 * step.x + 10, y: 50 }, "BOARD")).toBeUndefined();
    expect(gapAt(row, { x: SCENE_CARD.width + 10, y: SCENE_CARD.height + 20 }, "BOARD")).toBeUndefined();
    expect(gapAt(row, { x: 5 * step.x, y: 50 }, "BOARD")).toBeUndefined();
  });
});

describe("places to tap", () => {
  it("offers the end of every row and a new row below each act, one place in an empty act", () => {
    const actOf = (id: string) => (id === "x" ? "a2" : "a1");
    const scene = (id: string, column: number, row: number) => ({
      section: { id } as never,
      position: { x: column * step.x, y: row * step.y },
      neighbour: false,
    });
    const layout: CanvasLayout = {
      bands: [band("a1", 0), { ...band("a2", 4 * step.x), empty: true }],
      scenes: [scene("a", 0, 0), scene("b", 1, 0), scene("c", 0, 1), scene("moving", 1, 1)],
    };

    const targets = dropTargets(layout, "BOARD", "moving", actOf);

    expect(dropTargets({ bands: [band("a1", 0)], scenes: [scene("moving", 0, 0)] }, "BOARD", "moving", () => "a1")).toEqual([]);
    expect(targets.map((target) => [target.act, target.kind, target.place])).toEqual([
      ["a1", "end", { x: 2 * step.x, y: 0 }],
      ["a1", "end", { x: step.x, y: step.y }],
      ["a1", "row", { x: 0, y: 2 * step.y }],
      ["a2", "row", { x: 4 * step.x + 2 * step.x, y: 2 * step.y }],
    ]);
  });
});

describe("scenes and side scenes keep apart", () => {
  const side = (id: string, column: number, row: number) => ({ ...placed(id, column, row), side: true });

  it("fills the lane's places from its first to its last side scene, gaps included", () => {
    expect(laneFill([placed("a", 0, 0), side("s1", 0, 2), side("s2", 2, 2)], "BOARD")).toEqual([
      { x: 0, y: 2 * step.y },
      { x: step.x, y: 2 * step.y },
      { x: 2 * step.x, y: 2 * step.y },
    ]);
    expect(laneFill([placed("a", 0, 0)], "BOARD")).toEqual([]);
  });

  it("puts a scene among scenes, off the lane, and a side scene among side scenes", () => {
    const scenes = [placed("a", 0, 0), side("s1", 0, 1), side("s2", 2, 1)];
    const scene = arrangeAmong(scenes, false, "BOARD");
    expect(scene.group.map((entry) => entry.id)).toEqual(["a"]);
    expect(scene.taken).toContainEqual({ x: step.x, y: step.y });
    const sideScene = arrangeAmong(scenes, true, "BOARD");
    expect(sideScene.group.map((entry) => entry.id)).toEqual(["s1", "s2"]);
    expect(sideScene.taken).not.toContainEqual({ x: step.x, y: step.y });
  });

  it("offers places to tap of the moved scene's own kind", () => {
    const scene = (id: string, column: number, row: number, kind = "SCENE") => ({
      section: { id, kind } as never,
      position: { x: column * step.x, y: row * step.y },
      neighbour: false,
    });
    const layout: CanvasLayout = {
      bands: [band("a1", 0)],
      scenes: [scene("a", 0, 0), scene("b", 1, 0), scene("s1", 0, 1, "SIDE"), scene("movingScene", 2, 0), scene("movingSide", 1, 1, "SIDE")],
    };
    const places = (moving: string) => dropTargets(layout, "BOARD", moving, () => "a1").map((target) => [target.kind, target.place]);

    // A scene: the end of its row; the lane lies below the scenes, so a new row goes below everything.
    expect(places("movingScene")).toEqual([
      ["end", { x: 2 * step.x, y: 0 }],
      ["row", { x: 0, y: 2 * step.y }],
    ]);
    // A side scene: the end of the side scenes' row and a new row below everything.
    expect(places("movingSide")).toEqual([
      ["end", { x: step.x, y: step.y }],
      ["row", { x: 0, y: 2 * step.y }],
    ]);
  });
});

describe("snapping to neighbours", () => {
  const others = [{ x: 0, y: 0 }];

  it("snaps into a neighbour's column or row, and to the usual distance beside it", () => {
    expect(snapOf({ x: 6, y: 300 }, others, "BOARD", 10).point).toEqual({ x: 0, y: 300 });
    expect(snapOf({ x: step.x + 4, y: -7 }, others, "BOARD", 10).point).toEqual({ x: step.x, y: 0 });
  });

  it("draws a line through what it lines up with, and leaves a card alone far from others", () => {
    expect(snapOf({ x: 6, y: 300 }, others, "BOARD", 10).guides).toEqual({ x: [SCENE_CARD.width / 2], y: [] });
    expect(snapOf({ x: 500, y: 500 }, others, "BOARD", 10)).toEqual({ point: { x: 500, y: 500 }, guides: { x: [], y: [] } });
  });
});
