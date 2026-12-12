import { describe, expect, it } from "vitest";

import { bandAt, dropTargets, insertAt, rowsOf, sceneAt, snapOf } from "@/modules/storylines/canvasArrange";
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
});
const placed = (id: string, column: number, row: number) => ({ id, position: { x: column * step.x, y: row * step.y } });

describe("the act a dragged scene goes to", () => {
  const bands = [band("a1", 0), band("a2", 4 * step.x)];

  it("is the band under the pointer, its own over empty space", () => {
    expect(bandAt(bands, { x: 10, y: 10 }, "a2")).toBe("a1");
    expect(bandAt(bands, { x: 4 * step.x + 10, y: 10 }, "a1")).toBe("a2");
    expect(bandAt(bands, { x: 3.5 * step.x, y: 10 }, "a1")).toBe("a1");
    expect(bandAt(bands, { x: 3.5 * step.x, y: 10 }, "a2")).toBe("a2");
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
