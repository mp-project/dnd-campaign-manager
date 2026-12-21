import { difficultyMethodOf, rateEncounter } from "#core/rules/encounterDifficulty";

const goblins = (count: number) => [{ experience: 50, count }];

describe("encounter difficulty", () => {
  it("takes the method from the ruleset's edition", () => {
    expect(difficultyMethodOf(2014)).toBe("DMG_2014");
    expect(difficultyMethodOf(2024)).toBe("DMG_2024");
    expect(difficultyMethodOf(null)).toBe("DMG_2024");
  });

  it("rates 2024 encounters by the lowest budget they fit", () => {
    const party = { size: 4, level: 1 };

    expect(rateEncounter("DMG_2024", party, goblins(4))).toMatchObject({
      experience: 200,
      adjustedExperience: 200,
      multiplier: null,
      thresholds: { EASY: 200, MEDIUM: 300, HARD: 400, DEADLY: null },
      rating: "EASY",
    });
    expect(rateEncounter("DMG_2024", party, goblins(5)).rating).toBe("MEDIUM");
    expect(rateEncounter("DMG_2024", party, goblins(8)).rating).toBe("HARD");
    expect(rateEncounter("DMG_2024", party, goblins(9)).rating).toBe("DEADLY");
    expect(rateEncounter("DMG_2024", { size: 5, level: 20 }, goblins(1)).thresholds).toEqual({
      EASY: 32_000,
      MEDIUM: 66_000,
      HARD: 110_000,
      DEADLY: null,
    });
  });

  it("multiplies 2014 experience by the number of monsters, a step up for small and down for large groups", () => {
    const party = { size: 4, level: 1 };

    // One monster: ×1; 50 XP is below easy (100).
    expect(rateEncounter("DMG_2014", party, goblins(1))).toMatchObject({ adjustedExperience: 50, multiplier: 1, rating: "TRIVIAL" });
    // Two: ×1.5 → 150 (easy 100, medium 200).
    expect(rateEncounter("DMG_2014", party, goblins(2))).toMatchObject({ adjustedExperience: 150, multiplier: 1.5, rating: "EASY" });
    // Four: ×2 → 400, deadly for four characters of level 1.
    expect(rateEncounter("DMG_2014", party, goblins(4))).toMatchObject({
      experience: 200,
      adjustedExperience: 400,
      multiplier: 2,
      thresholds: { EASY: 100, MEDIUM: 200, HARD: 300, DEADLY: 400 },
      rating: "DEADLY",
    });
    expect(rateEncounter("DMG_2014", party, goblins(15)).multiplier).toBe(4);
    // Two characters: one step up; six: one step down.
    expect(rateEncounter("DMG_2014", { size: 2, level: 1 }, goblins(1)).multiplier).toBe(1.5);
    expect(rateEncounter("DMG_2014", { size: 6, level: 1 }, goblins(1)).multiplier).toBe(0.5);
    expect(rateEncounter("DMG_2014", { size: 2, level: 1 }, goblins(20)).multiplier).toBe(5);
  });

  it("rates nothing without monsters", () => {
    expect(rateEncounter("DMG_2014", { size: 4, level: 3 }, [])).toMatchObject({ monsterCount: 0, experience: 0, rating: null });
    expect(rateEncounter("DMG_2024", { size: 4, level: 3 }, [{ experience: 200, count: 0 }]).rating).toBeNull();
  });
});
