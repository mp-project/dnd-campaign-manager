import { describe, expect, it } from "vitest";

import type { StorylineSectionSummary } from "@/modules/storylines/api";
import { blankConnection, blankRoute, checkStoryline, type StorylineForm } from "@/modules/storylines/storylineEditing";

const form = (patch: Partial<StorylineForm> = {}): StorylineForm => ({
  name: "Der Nebelpakt",
  summary: "",
  status: "ACTIVE",
  structure: "BRANCHING",
  state: "PLANNED",
  acts: [],
  routes: [],
  connections: [],
  description: "",
  gmNotes: "",
  playlistAssetId: null,
  ...patch,
});
const scene = (id: string): StorylineSectionSummary => ({ id, kind: "SCENE", status: "ACTIVE", actKey: null, outcomes: [] }) as unknown as StorylineSectionSummary;
const keysOf = (issues: Map<string, { key: string }>) => Object.fromEntries([...issues].map(([path, issue]) => [path, issue.key]));

describe("storyline routes", () => {
  it("gives a new route the first colour no other route has", () => {
    const first = blankRoute([]);
    expect(first.color).toBe("BURGUNDY");
    const second = blankRoute([first]);
    expect(second.color).toBe("BLUE");
    expect(second.key).not.toBe(first.key);
  });

  it("needs a name and keeps names and descriptions within the API's limits", () => {
    const routes = [
      { ...blankRoute([]), key: "r1", name: " " },
      { ...blankRoute([]), key: "r2", name: "x".repeat(61), description: "y".repeat(201) },
    ];
    expect(keysOf(checkStoryline(form({ routes }), []))).toEqual({
      "routes.r1.name": "required",
      "routes.r2.name": "tooLong",
      "routes.r2.description": "tooLong",
    });
  });

  it("allows at most twelve routes", () => {
    const routes = Array.from({ length: 13 }, (_, index) => ({ ...blankRoute([]), key: `r${index}`, name: `Route ${index}` }));
    expect(keysOf(checkStoryline(form({ routes }), []))).toEqual({ routes: "tooMany" });
  });

  it("refuses a way on a route the storyline doesn't have", () => {
    const way = { ...blankConnection([]), fromSectionId: "a", toSectionId: "b", routeKey: "gone" };
    expect(keysOf(checkStoryline(form({ connections: [way] }), [scene("a"), scene("b")]))).toEqual({ [`connections.${way.key}.route`]: "ROUTE_MISSING" });
    const route = { ...blankRoute([]), key: "gone", name: "Der Verrat" };
    expect(keysOf(checkStoryline(form({ routes: [route], connections: [way] }), [scene("a"), scene("b")]))).toEqual({});
  });
});
