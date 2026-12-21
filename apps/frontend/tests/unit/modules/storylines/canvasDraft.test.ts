import { describe, expect, it } from "vitest";

import type { Storyline } from "@/modules/storylines/api";
import { connectionsBody, movedWay, newWay, type Way, wayChanges, wayProblem } from "@/modules/storylines/canvasDraft";

const scene = (id: string, kind = "SCENE", status = "ACTIVE") => ({ id, kind, status, outcomes: [] });
const way = (key: string, from: string, to: string, extra: Partial<Way> = {}): Way => ({
  key,
  fromSectionId: from,
  toSectionId: to,
  outcomeKeys: [],
  note: null,
  condition: null,
  routeKey: null,
  ...extra,
});
const storyline = (structure: "LINEAR" | "BRANCHING") =>
  ({
    structure,
    sections: [scene("a", "START"), scene("b"), scene("c"), scene("end", "END"), scene("old", "SCENE", "ARCHIVED"), scene("side", "SIDE")],
  }) as unknown as Pick<Storyline, "structure" | "sections">;

describe("where a way may run", () => {
  const ways = [way("w1", "a", "b")];

  it("refuses a way to itself, from an end, to an archived scene and a second way between two scenes", () => {
    expect(wayProblem(storyline("BRANCHING"), ways, "b", "b")).toBe("self");
    expect(wayProblem(storyline("BRANCHING"), ways, "end", "a")).toBe("fromEnd");
    expect(wayProblem(storyline("BRANCHING"), ways, "b", "old")).toBe("inactive");
    expect(wayProblem(storyline("BRANCHING"), ways, "a", "b")).toBe("pair");
    expect(wayProblem(storyline("BRANCHING"), ways, "side", "b")).toBe("side");
    expect(wayProblem(storyline("BRANCHING"), ways, "b", "side")).toBe("side");
    expect(wayProblem(storyline("BRANCHING"), ways, "a", "c")).toBeNull();
  });

  it("allows one way on per scene in a linear storyline", () => {
    expect(wayProblem(storyline("LINEAR"), ways, "a", "c")).toBe("linear");
    expect(wayProblem(storyline("LINEAR"), ways, "b", "c")).toBeNull();
  });

  it("doesn't count the way being moved", () => {
    expect(wayProblem(storyline("LINEAR"), ways, "a", "c", "w1")).toBeNull();
    expect(wayProblem(storyline("BRANCHING"), ways, "a", "b", "w1")).toBeNull();
  });
});

describe("ways in the draft", () => {
  it("names a new way with a free key, open at every outcome", () => {
    expect(newWay([way("way_1", "a", "b")], "b", "c")).toEqual(way("way_2", "b", "c"));
  });

  it("keeps outcomes, condition and route when only the end moves, drops the outcomes with another start", () => {
    const condition = { type: "FLAG", flagId: "m1" } as const;
    const taken = way("w1", "a", "b", { outcomeKeys: ["o1"], condition, routeKey: "r1" });

    expect(movedWay(taken, "a", "c")).toEqual({ ...taken, toSectionId: "c" });
    expect(movedWay(taken, "b", "c")).toEqual({ ...taken, fromSectionId: "b", toSectionId: "c", outcomeKeys: [] });
  });

  it("counts added, changed and removed ways and marks the first two", () => {
    const stored = [way("w1", "a", "b"), way("w2", "b", "c"), way("w3", "c", "end")];
    const draft = [way("w1", "a", "b"), way("w2", "b", "end"), way("w4", "a", "c")];

    const changes = wayChanges(stored, draft);

    expect([...changes.changed].sort()).toEqual(["w2", "w4"]);
    expect(changes.count).toBe(3);
    expect(wayChanges(stored, stored).count).toBe(0);
  });

  it("sends every way whole, condition and route included", () => {
    const condition = { type: "FLAG", flagId: "m1" } as const;
    expect(connectionsBody([way("w1", "a", "b", { condition, routeKey: "r1" })])).toEqual([way("w1", "a", "b", { condition, routeKey: "r1" })]);
  });
});
