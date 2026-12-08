import { describe, expect, it } from "vitest";

import type { MonsterListItem } from "@/modules/monsters/api";
import { averageDamage } from "@/modules/monsters/format";
import { challengeValue, compareMonsters, type MonsterCriteria, monsterMatches } from "@/modules/monsters/model";

const full = (id: string, name: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    name,
    view: "FULL",
    assetId: `asset-${id}`,
    creatureType: "HUMANOID",
    size: "MEDIUM",
    challengeRating: "1",
    experience: 200,
    habitats: [],
    knowledge: "APPEARANCE",
    epithet: null,
    summary: null,
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...extra,
  }) as unknown as MonsterListItem;

const NONE: MonsterCriteria = { needle: "", types: [], challenge: [], habitats: [], knowledge: [], visibility: [], visibilityOf: () => null };

describe("monsters model", () => {
  it("reads challenge ratings as numbers", () => {
    expect(["0", "1/8", "1/4", "1/2", "1", "30"].map(challengeValue)).toEqual([0, 0.125, 0.25, 0.5, 1, 30]);
  });

  it("finds monsters by name, epithet and summary", () => {
    const goblin = full("1", "Goblin", { epithet: "Grünhaut", summary: "Klein und gemein" });

    expect(monsterMatches(goblin, { ...NONE, needle: "grunhaut" })).toBe(true);
    expect(monsterMatches(goblin, { ...NONE, needle: "gemein" })).toBe(true);
    expect(monsterMatches(goblin, { ...NONE, needle: "drache" })).toBe(false);
  });

  it("filters by type, challenge range, habitat, knowledge and visibility", () => {
    const goblin = full("1", "Goblin", { challengeRating: "1/4", habitats: ["FOREST"], knowledge: "KNOWN" });
    const hidden = full("2", "Schatten", { challengeRating: null, habitats: null });

    expect(monsterMatches(goblin, { ...NONE, types: ["HUMANOID"] })).toBe(true);
    expect(monsterMatches(goblin, { ...NONE, types: ["DRAGON"] })).toBe(false);
    expect(monsterMatches(goblin, { ...NONE, challenge: ["0-1"] })).toBe(true);
    expect(monsterMatches(goblin, { ...NONE, challenge: ["2-4", "17-30"] })).toBe(false);
    // What players don't know never matches a filter on it.
    expect(monsterMatches(hidden, { ...NONE, challenge: ["0-1"] })).toBe(false);
    expect(monsterMatches(hidden, { ...NONE, habitats: ["FOREST"] })).toBe(false);
    expect(monsterMatches(goblin, { ...NONE, habitats: ["FOREST", "SWAMP"] })).toBe(true);
    expect(monsterMatches(goblin, { ...NONE, knowledge: ["FULL"] })).toBe(false);
    expect(monsterMatches(goblin, { ...NONE, visibility: ["gm"] })).toBe(false);
    expect(monsterMatches(goblin, { ...NONE, visibility: ["gm"], visibilityOf: () => "gm" })).toBe(true);
  });

  it("orders by name, by challenge rating (highest first) or by last change", () => {
    const rows = [
      full("1", "Ork", { challengeRating: "1/2", updatedAt: "2026-12-03T10:00:00.000Z" }),
      full("2", "Drache", { challengeRating: "10" }),
      full("3", "Goblin", { challengeRating: "1/4" }),
    ];
    const names = (sort: string) => [...rows].sort(compareMonsters(sort)).map((row) => row.name);

    expect(names("name")).toEqual(["Drache", "Goblin", "Ork"]);
    expect(names("challenge")).toEqual(["Drache", "Ork", "Goblin"]);
    expect(names("updated")[0]).toBe("Ork");
  });

  it("averages damage dice as stat blocks print them", () => {
    expect(averageDamage({ dice: 1, faces: 6, bonus: 2 })).toBe(5);
    expect(averageDamage({ dice: 2, faces: 6, bonus: 0 })).toBe(7);
    expect(averageDamage({ dice: 1, faces: 4, bonus: -3 })).toBe(1);
    expect(averageDamage({ dice: null, faces: null, bonus: 3 })).toBe(3);
  });
});
