import { grownClassOf, levelProgressOf, rollsWithNewLevel } from "#src/modules/characters/domain/LevelProgress";

const THRESHOLDS = [0, 300, 900, 2700].map((experience, index) => ({ level: index + 1, experience }));

describe("level progress", () => {
  const base = { mode: "XP" as const, rollHitPoints: false, milestoneLevel: null, thresholds: THRESHOLDS };

  it("follows the experience table and stops where it names no threshold", () => {
    expect(levelProgressOf({ ...base, experience: 899, level: 1 })).toMatchObject({ availableLevel: 2, nextLevelAt: 300, canLevelUp: true });
    expect(levelProgressOf({ ...base, experience: 99_999, level: 2 })).toMatchObject({ availableLevel: 4, nextLevelAt: 900 });
    expect(levelProgressOf({ ...base, experience: 99_999, level: 4 })).toMatchObject({ availableLevel: 4, nextLevelAt: null, canLevelUp: false });
  });

  it("never takes a level away and counts milestones in that mode", () => {
    expect(levelProgressOf({ ...base, experience: 0, level: 3 })).toMatchObject({ availableLevel: 3, canLevelUp: false });
    expect(levelProgressOf({ ...base, mode: "MILESTONE", experience: 5000, milestoneLevel: 2, level: 1 })).toMatchObject({
      availableLevel: 2,
      nextLevelAt: null,
    });
    expect(levelProgressOf({ ...base, mode: "MILESTONE", experience: 0, level: 1 })).toMatchObject({ availableLevel: 1 });
  });

  it("finds the one class a level-up raises", () => {
    const before = [{ key: "a", level: 2, hitPointRolls: [] }];
    expect(grownClassOf(before, [{ key: "a", level: 3, hitPointRolls: [] }])).toEqual({ key: "a", index: 0, level: 3 });
    expect(grownClassOf(before, [...before, { key: "b", level: 1, hitPointRolls: [] }])).toEqual({ key: "b", index: 1, level: 1 });
    expect(grownClassOf(before, [{ key: "a", level: 4, hitPointRolls: [] }])).toBeNull();
    expect(grownClassOf(before, [{ key: "b", level: 1, hitPointRolls: [] }, ...before])).toBeNull();
    expect(grownClassOf(before, before)).toBeNull();
  });

  it("puts the new level's hit points at its place", () => {
    expect(rollsWithNewLevel({ key: "a", level: 4, hitPointRolls: [] }, { startingRow: true, fixed: 6, gained: 9 })).toEqual([6, 6, 9]);
    expect(rollsWithNewLevel({ key: "a", level: 2, hitPointRolls: [3, 4] }, { startingRow: true, fixed: 6, gained: 9 })).toEqual([9]);
    expect(rollsWithNewLevel({ key: "b", level: 1, hitPointRolls: [] }, { startingRow: false, fixed: 4, gained: 2 })).toEqual([2]);
  });
});
