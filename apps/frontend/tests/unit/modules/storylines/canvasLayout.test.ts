import { describe, expect, it } from "vitest";

import type { Storyline, StorylineSectionSummary } from "@/modules/storylines/api";
import {
  boardLayout,
  canvasActKeys,
  focusLayout,
  generatedLayout,
  landingAmong,
  LOOSE_ACT,
  ranksOf,
  SCENE_CARD,
  stepOf,
  arrangedPositions,
  shownConnections,
} from "@/modules/storylines/canvasLayout";

const scene = (id: string, actKey: string | null, kind: StorylineSectionSummary["kind"] = "SCENE", status = "ACTIVE") =>
  ({ id, name: id, actKey, kind, status, endKind: kind === "END" ? "GOOD" : null, outcomes: [] }) as unknown as StorylineSectionSummary;
const way = (from: string, to: string) =>
  ({ key: `${from}-${to}`, fromSectionId: from, toSectionId: to, outcomeKeys: [], note: null, condition: null, routeKey: null }) as Storyline["connections"][number];

function storyline(parts: Partial<Pick<Storyline, "acts" | "sections" | "connections" | "positions">>) {
  return {
    acts: [
      { key: "a1", title: "Akt 1", summary: null },
      { key: "a2", title: "Akt 2", summary: null },
    ],
    sections: [],
    connections: [],
    positions: { BOARD: [], FOCUS: [] },
    ...parts,
  } as Pick<Storyline, "acts" | "sections" | "connections" | "positions">;
}

describe("ranks along the ways", () => {
  it("counts the longest way from the start", () => {
    const sections = [scene("start", "a1", "START"), scene("b", "a1"), scene("c", "a1"), scene("d", "a1")];
    const ranks = ranksOf(sections, [way("start", "b"), way("b", "c"), way("start", "c"), way("c", "d")]);

    expect(Object.fromEntries(ranks)).toEqual({ start: 0, b: 1, c: 2, d: 3 });
  });

  it("leaves the way back of a cycle out", () => {
    const sections = [scene("start", "a1", "START"), scene("b", "a1"), scene("c", "a1")];
    const ranks = ranksOf(sections, [way("start", "b"), way("b", "c"), way("c", "b")]);

    expect(Object.fromEntries(ranks)).toEqual({ start: 0, b: 1, c: 2 });
  });

  it("starts scenes only a cycle reaches where they are first met", () => {
    const sections = [scene("x", "a1"), scene("y", "a1")];
    const ranks = ranksOf(sections, [way("x", "y"), way("y", "x")]);

    expect(new Set(ranks.values())).toEqual(new Set([0, 1]));
  });
});

describe("generated layout", () => {
  const story = storyline({
    sections: [scene("start", "a1", "START"), scene("b", "a1"), scene("end", "a1", "END"), scene("c", "a2"), scene("loose", null)],
    connections: [way("start", "b"), way("b", "end"), way("b", "c")],
  });

  it("lays the acts out as columns from left to right, loose scenes last", () => {
    const layout = generatedLayout(story, "BOARD");

    expect(canvasActKeys(story)).toEqual(["a1", "a2", LOOSE_ACT]);
    expect(layout.get("start")!.x).toBeLessThan(layout.get("b")!.x);
    expect(layout.get("b")!.x).toBeLessThan(layout.get("end")!.x);
    expect(layout.get("end")!.x).toBeLessThan(layout.get("c")!.x);
    expect(layout.get("c")!.x).toBeLessThan(layout.get("loose")!.x);
  });

  it("is the same every time", () => {
    expect(generatedLayout(story, "BOARD")).toEqual(generatedLayout(story, "BOARD"));
  });

  it("stacks scenes of one column without overlap", () => {
    const branching = storyline({
      sections: [scene("start", "a1", "START"), scene("left", "a1"), scene("right", "a1")],
      connections: [way("start", "left"), way("start", "right")],
    });
    const layout = generatedLayout(branching, "BOARD");

    expect(layout.get("left")!.x).toBe(layout.get("right")!.x);
    expect(Math.abs(layout.get("left")!.y - layout.get("right")!.y)).toBeGreaterThanOrEqual(SCENE_CARD.height);
  });
});

describe("board", () => {
  it("keeps stored positions and lays out the rest, archived scenes left out", () => {
    const story = storyline({
      sections: [scene("start", "a1", "START"), scene("b", "a1"), scene("gone", "a1", "SCENE", "ARCHIVED")],
      positions: { BOARD: [{ sectionId: "b", x: 900, y: 40 }], FOCUS: [] },
    });
    const { scenes } = boardLayout(story);

    expect(scenes.map((entry) => entry.section.id)).toEqual(["start", "b"]);
    expect(scenes.find((entry) => entry.section.id === "b")!.position).toEqual({ x: 900, y: 40 });
  });

  it("draws a band around each act's scenes and a placeholder for an empty act", () => {
    const story = storyline({ sections: [scene("start", "a1", "START")] });
    const { bands, scenes } = boardLayout(story);
    const first = bands.find((band) => band.key === "a1")!;
    const point = scenes[0]!.position;

    expect(first.empty).toBe(false);
    expect(first.position.x).toBeLessThan(point.x);
    expect(first.position.x + first.width).toBeGreaterThan(point.x + SCENE_CARD.width);
    expect(bands.find((band) => band.key === "a2")).toMatchObject({ empty: true, title: "Akt 2" });
  });
});

describe("focus", () => {
  const story = storyline({
    sections: [scene("start", "a1", "START"), scene("b", "a1"), scene("c", "a2"), scene("d", "a2"), scene("end", "a2", "END")],
    connections: [way("start", "b"), way("b", "c"), way("c", "d"), way("d", "end")],
    positions: { BOARD: [{ sectionId: "c", x: 5000, y: 5000 }], FOCUS: [] },
  });

  it("shows the act's scenes and dims the scenes its ways lead from", () => {
    const layout = focusLayout(story, "a2");
    const neighbour = layout.scenes.find((entry) => entry.section.id === "b")!;
    const own = layout.scenes.find((entry) => entry.section.id === "c")!;

    expect(layout.scenes.filter((entry) => !entry.neighbour).map((entry) => entry.section.id).sort()).toEqual(["c", "d", "end"]);
    expect(neighbour.neighbour).toBe(true);
    expect(neighbour.position.x).toBeLessThan(layout.bands[0]!.position.x);
    // The board's positions don't count in the focus.
    expect(own.position).not.toEqual({ x: 5000, y: 5000 });
  });

  it("puts the scenes the act leads to on the right", () => {
    const layout = focusLayout(story, "a1");
    const band = layout.bands[0]!;
    const next = layout.scenes.find((entry) => entry.section.id === "c")!;

    expect(next.neighbour).toBe(true);
    expect(next.position.x).toBeGreaterThan(band.position.x + band.width);
  });

  it("shows ways only between shown scenes, not between two neighbours", () => {
    const linked = storyline({
      sections: [scene("x", "a1"), scene("y", "a2"), scene("z", "a2"), scene("w", "a1")],
      connections: [way("x", "y"), way("x", "z"), way("y", "z"), way("z", "w")],
    });
    const layout = focusLayout(linked, "a1");

    expect(shownConnections(linked, layout).map((connection) => connection.key).sort()).toEqual(["x-y", "x-z", "z-w"]);
  });
});

describe("acts side by side", () => {
  it("shifts an act reaching into the room of the acts before it, so bands never overlap", () => {
    const story = storyline({
      sections: [scene("x", "a1"), scene("y", "a2")],
      positions: { BOARD: [{ sectionId: "x", x: 500, y: 100 }, { sectionId: "y", x: 100, y: 100 }], FOCUS: [] },
    } as never);
    const { bands, scenes } = boardLayout(story);
    const [first, second] = bands;

    expect(second!.position.x).toBeGreaterThan(first!.position.x + first!.width);
    expect(second!.shift).toBeGreaterThan(0);
    expect(scenes.find((entry) => entry.section.id === "y")!.position.x).toBe(100 + second!.shift);
  });

  it("keeps a held place in its act's band and pushes the next act along", () => {
    const story = storyline({
      sections: [scene("x", "a1"), scene("y", "a2")],
      positions: { BOARD: [{ sectionId: "x", x: 0, y: 100 }, { sectionId: "y", x: 0, y: 100 }], FOCUS: [] },
    } as never);
    const plain = boardLayout(story);
    const held = boardLayout(story, { hold: new Map([["a1", [{ x: 2 * stepOf("BOARD").x, y: 100 }]]]) });

    expect(held.bands[0]!.width).toBe(plain.bands[0]!.width + 2 * stepOf("BOARD").x);
    expect(held.bands[1]!.position.x - plain.bands[1]!.position.x).toBe(2 * stepOf("BOARD").x);
  });

  it("lets a dragged scene land in free space, else on the nearest free place, at most one beyond", () => {
    const story = storyline({
      sections: [scene("x", "a1"), scene("z", "a1")],
      positions: { BOARD: [{ sectionId: "x", x: 0, y: 100 }, { sectionId: "z", x: 0, y: 100 + stepOf("BOARD").y }], FOCUS: [] },
    } as never);
    const layout = boardLayout(story);
    const band = layout.bands[0]!;
    const [x, z] = layout.scenes.map((entry) => entry.position);
    const step = stepOf("BOARD");
    const others = [x!];

    // Far right: the free place right of the scenes, never further.
    expect(landingAmong(band, others, { x: x!.x + 5 * step.x, y: x!.y }, "BOARD")).toEqual({ x: x!.x + step.x, y: x!.y });
    // On another card: the nearest free place, its own row first, then the one it left below.
    expect(landingAmong(band, others, { x: x!.x + 20, y: x!.y + 10 }, "BOARD")).toEqual({ x: x!.x + step.x, y: x!.y });
    expect(landingAmong(band, others, { x: x!.x - 20, y: x!.y + 120 }, "BOARD")).toEqual(z);
  });

  it("lands only on places of the act's grid when asked to", () => {
    const story = storyline({
      sections: [scene("x", "a1"), scene("z", "a1")],
      positions: { BOARD: [{ sectionId: "x", x: 0, y: 100 }, { sectionId: "z", x: 2 * stepOf("BOARD").x, y: 100 }], FOCUS: [] },
    } as never);
    const layout = boardLayout(story);
    const band = layout.bands[0]!;
    const [x, z] = layout.scenes.map((entry) => entry.position);
    const step = stepOf("BOARD");

    // Free space between places: free placement keeps it, the grid takes the nearest place.
    const between = { x: x!.x + step.x - 30, y: x!.y };
    expect(landingAmong(band, [x!, z!], between, "BOARD")).toEqual(between);
    expect(landingAmong(band, [x!, z!], between, "BOARD", true)).toEqual({ x: x!.x + step.x, y: x!.y });
  });

  it("sets scenes lying on each other apart in their row, nothing else moves", () => {
    const step = stepOf("BOARD");
    const story = storyline({
      sections: [scene("x", "a1"), scene("y", "a1"), scene("w", "a1"), scene("v", "a1")],
      positions: {
        BOARD: [
          { sectionId: "x", x: 0, y: 100 },
          { sectionId: "y", x: 40, y: 140 },
          { sectionId: "w", x: step.x, y: 100 },
          { sectionId: "v", x: 0, y: 100 + 2 * step.y },
        ],
        FOCUS: [],
      },
    } as never);
    const layout = boardLayout(story);
    const shift = layout.bands[0]!.shift;
    const at = new Map(layout.scenes.map((entry) => [entry.section.id, { x: entry.position.x - shift, y: entry.position.y }]));

    expect(at.get("x")).toEqual({ x: 0, y: 100 });
    expect(at.get("w")).toEqual({ x: step.x, y: 100 });
    // y overlapped x, then w: it moves past both, on its own height.
    expect(at.get("y")).toEqual({ x: 2 * step.x, y: 140 });
    expect(at.get("v")).toEqual({ x: 0, y: 100 + 2 * step.y });
  });

  it("arranges every scene of the view as the generated layout has it", () => {
    const story = storyline({
      sections: [scene("x", "a1"), scene("y", "a2")],
      positions: { BOARD: [{ sectionId: "x", x: 500, y: 100 }], FOCUS: [] },
    } as never);
    const generated = generatedLayout(story, "BOARD");

    expect(arrangedPositions(story, "BOARD", null)).toEqual([
      { sectionId: "x", ...generated.get("x") },
      { sectionId: "y", ...generated.get("y") },
    ]);
    expect(arrangedPositions(story, "FOCUS", "a2").map((entry) => entry.sectionId)).toEqual(["y"]);
  });
});


describe("room to put scenes", () => {
  const story = storyline({
    sections: [scene("x", "a1"), scene("y", "a2")],
    positions: { BOARD: [{ sectionId: "x", x: 0, y: 100 }, { sectionId: "y", x: 2000, y: 100 }], FOCUS: [] },
  } as never);

  it("keeps bands around their scenes, with a free column and row only while targets are tapped", () => {
    const [tight] = boardLayout(story).bands;
    const [roomy] = boardLayout(story, { withRoom: true }).bands;

    expect(tight!.width).toBeLessThan(2 * SCENE_CARD.width);
    expect(roomy!.width).toBeGreaterThan(2 * SCENE_CARD.width);
    expect(roomy!.height).toBeGreaterThan(2 * SCENE_CARD.height);
  });

  it("gives an act the room it was given by hand, and moves the acts after it on", () => {
    const plain = boardLayout(story).bands;
    const grown = boardLayout(story, { rooms: new Map([["a1", { columns: 2, rows: 1 }]]) }).bands;

    expect(grown[0]!.width - plain[0]!.width).toBe(2 * stepOf("BOARD").x);
    expect(grown[0]!.height - plain[0]!.height).toBe(stepOf("BOARD").y);
    expect(grown[1]!.position.x).toBeGreaterThanOrEqual(grown[0]!.position.x + grown[0]!.width);
  });

});

describe("side scenes on the canvas", () => {
  it("lie in a row of their own below the act's other scenes, inside a lane", () => {
    const whole = storyline({
      sections: [scene("start", "a1", "START"), scene("b", "a1"), scene("s1", "a1", "SIDE"), scene("s2", "a1", "SIDE")],
      connections: [way("start", "b")],
    });
    const layout = generatedLayout(whole, "BOARD");
    const below = Math.max(layout.get("start")!.y, layout.get("b")!.y) + SCENE_CARD.height;
    expect(layout.get("s1")!.y).toBeGreaterThan(below);
    expect(layout.get("s2")!.y).toBe(layout.get("s1")!.y);
    expect(layout.get("s2")!.x).toBeGreaterThan(layout.get("s1")!.x);

    const { bands, scenes } = boardLayout(whole);
    const band = bands.find((entry) => entry.key === "a1")!;
    const lane = band.sideLane!;
    for (const id of ["s1", "s2"]) {
      const at = scenes.find((entry) => entry.section.id === id)!.position;
      expect(at.x - band.position.x).toBeGreaterThanOrEqual(lane.x);
      expect(at.y - band.position.y).toBeGreaterThanOrEqual(lane.y);
      expect(at.x - band.position.x + SCENE_CARD.width).toBeLessThanOrEqual(lane.x + lane.width);
      expect(at.y - band.position.y + SCENE_CARD.height).toBeLessThanOrEqual(lane.y + lane.height);
    }
    expect(bands.find((entry) => entry.key === "a2")?.sideLane ?? null).toBeNull();
  });

  it("carries the lane's label below the cards when a side scene lies in the act's top row", () => {
    const below = storyline({
      sections: [scene("start", "a1", "START"), scene("s1", "a1", "SIDE")],
      positions: { BOARD: [{ sectionId: "s1", x: 400, y: 64 }], FOCUS: [] },
    });
    const { bands, scenes } = boardLayout(below);
    const band = bands.find((entry) => entry.key === "a1")!;
    const lane = band.sideLane!;
    const card = scenes.find((entry) => entry.section.id === "s1")!.position;
    expect(lane.labelBelow).toBe(true);
    expect(lane.y).toBeGreaterThan(card.y - band.position.y - 30);
    expect(lane.y + lane.height).toBeGreaterThan(card.y - band.position.y + SCENE_CARD.height + 20);

    const { bands: apart } = boardLayout(storyline({ sections: [scene("start", "a1", "START"), scene("s1", "a1", "SIDE")] }));
    expect(apart.find((entry) => entry.key === "a1")!.sideLane!.labelBelow).toBe(false);
  });
});
