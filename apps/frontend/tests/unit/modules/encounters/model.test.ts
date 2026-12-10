import { describe, expect, it } from "vitest";

import type { EncounterDifficulty, EncounterListItem } from "@/modules/encounters/api";
import {
  compareEncounters,
  difficultyScale,
  type EncounterCriteria,
  encounterMatches,
  gridCells,
  opponentCount,
  stateLookOf,
  stateTargetsOf,
} from "@/modules/encounters/model";

const difficulty = (extra: Partial<EncounterDifficulty> = {}): EncounterDifficulty => ({
  method: "DMG_2014",
  party: { size: 4, level: 1, source: "CAMPAIGN" },
  monsterCount: 2,
  experience: 100,
  adjustedExperience: 150,
  multiplier: 1.5,
  thresholds: { EASY: 100, MEDIUM: 200, HARD: 300, DEADLY: 400 },
  rating: "EASY",
  difficulty: "EASY",
  ...extra,
});

const full = (id: string, name: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    name,
    view: "FULL",
    assetId: `asset-${id}`,
    summary: null,
    type: "COMBAT",
    state: "PLANNED",
    outcome: null,
    locationAssetId: null,
    monsters: [],
    references: [],
    difficulty: difficulty(),
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...extra,
  }) as unknown as EncounterListItem;

const NONE: EncounterCriteria = { needle: "", types: [], states: [], difficulties: [], locations: [], visibility: [], visibilityOf: () => null };

describe("encounters model", () => {
  it("offers every other state and outcome to move to", () => {
    const targets = stateTargetsOf({ state: "COMPLETED", outcome: "VICTORY" });
    expect(targets).toContainEqual({ state: "COMPLETED", outcome: "DEFEAT" });
    expect(targets).toContainEqual({ state: "PLANNED", outcome: null });
    expect(targets).not.toContainEqual({ state: "COMPLETED", outcome: "VICTORY" });
    expect(stateTargetsOf({ state: "PLANNED", outcome: null })).toHaveLength(6);
  });

  it("shows a completed encounter by its outcome", () => {
    expect(stateLookOf({ state: "COMPLETED", outcome: "DEFEAT" }).icon).toBe("orig-totenkopf");
    expect(stateLookOf({ state: "ACTIVE", outcome: null }).icon).toBe("ui-play");
  });

  it("counts opponents by their number", () => {
    const encounter = full("1", "Überfall", { monsters: [{ monsterAssetId: "a", count: 3 }, { monsterAssetId: "b", count: 2 }] });
    expect(opponentCount(encounter)).toBe(5);
  });

  it("finds encounters by name, summary and place, and filters", () => {
    const ambush = full("1", "Überfall am Nordtor", {
      summary: "Banditen greifen an",
      locationAssetId: "place",
      references: [{ assetId: "place", assetType: "LOCATION", name: "Nordmark" }],
    });
    expect(encounterMatches(ambush, { ...NONE, needle: "uberfall" })).toBe(true);
    expect(encounterMatches(ambush, { ...NONE, needle: "nordmark" })).toBe(true);
    expect(encounterMatches(ambush, { ...NONE, locations: ["place"] })).toBe(true);
    expect(encounterMatches(ambush, { ...NONE, difficulties: ["HARD"] })).toBe(false);
    expect(encounterMatches(ambush, { ...NONE, types: ["SOCIAL"] })).toBe(false);
    // Without known shares the visibility filter matches nothing.
    expect(encounterMatches(ambush, { ...NONE, visibility: ["gm"] })).toBe(false);
  });

  it("sorts the hardest first and those without difficulty last", () => {
    const none = full("1", "A", { difficulty: difficulty({ rating: null, difficulty: null }) });
    const hard = full("2", "B", { difficulty: difficulty({ difficulty: "HARD" }) });
    const easy = full("3", "C");
    expect([none, easy, hard].sort(compareEncounters("difficulty")).map((row) => row.name)).toEqual(["B", "C", "A"]);
  });

  it("lays the 2014 thresholds out as zones from trivial to deadly", () => {
    const scale = difficultyScale(difficulty());
    expect(scale.zones.map((zone) => zone.rating)).toEqual(["TRIVIAL", "EASY", "MEDIUM", "HARD", "DEADLY"]);
    expect(scale.value).toBe(150);
    expect(scale.max).toBe(500);
  });

  it("lays the 2024 budgets out as zones up to beyond high", () => {
    const scale = difficultyScale(
      difficulty({ method: "DMG_2024", multiplier: null, adjustedExperience: 900, thresholds: { EASY: 200, MEDIUM: 400, HARD: 600, DEADLY: null } }),
    );
    expect(scale.zones).toEqual([
      { rating: "EASY", from: 0, to: 200 },
      { rating: "MEDIUM", from: 200, to: 400 },
      { rating: "HARD", from: 400, to: 600 },
      { rating: "DEADLY", from: 600, to: 945 },
    ]);
  });
});

describe("battle map grid", () => {
  it("counts whole cells after the offsets, an edge cut off by at most 3 % included", () => {
    expect(gridCells({ cellsAcross: 24, offsetX: 0, offsetY: 0 }, 3 / 2)).toEqual({ columns: 24, rows: 16 });
    expect(gridCells({ cellsAcross: 24, offsetX: 0.5, offsetY: 0.5 }, 3 / 2)).toEqual({ columns: 23, rows: 15 });
    expect(gridCells({ cellsAcross: 12, offsetX: 0, offsetY: 0 }, 1066 / 889)).toEqual({ columns: 12, rows: 10 });
  });
});
