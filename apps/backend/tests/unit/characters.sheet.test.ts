import { computeSheet, type SheetInput } from "#src/modules/characters/domain/CharacterSheet";

const input = (patch: Partial<SheetInput> = {}): SheetInput => ({
  abilities: { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 },
  abilityIncreases: {},
  totals: { modifiers: {}, baseValues: {}, grants: [], advantages: [] },
  proficiencies: [],
  expertise: [],
  classes: [{ hitDie: "D10", level: 3, firstLevelHitPoints: 10, fixedHitPointsPerLevel: 6, hitPointRolls: [] }],
  rulesetProficiencyBonus: 2,
  walkingSpeed: 30,
  movement: [{ mode: "WALK", distance: null }],
  overrides: {},
  ...patch,
});

describe("character sheet", () => {
  it("computes abilities, saves, skills and hit points from what the character is built of", () => {
    const sheet = computeSheet(
      input({
        abilityIncreases: { str: 2, con: 1 },
        proficiencies: [
          { proficiencyType: "SAVING_THROW", code: "str", assetId: null, source: "class" },
          { proficiencyType: "SKILL", code: "athletics", assetId: null, source: "background" },
          { proficiencyType: "SKILL", code: "perception", assetId: null, source: "class" },
        ],
        expertise: ["athletics"],
      }),
    );

    expect(sheet.abilities.find((row) => row.ability === "str")).toMatchObject({ score: 17, modifier: 3 });
    expect(sheet.savingThrows.find((row) => row.ability === "str")).toMatchObject({ proficient: true, value: 5 });
    expect(sheet.savingThrows.find((row) => row.ability === "dex")).toMatchObject({ proficient: false, value: 2 });
    expect(sheet.skills.find((row) => row.skill === "athletics")).toMatchObject({ proficiency: "EXPERTISE", value: 7 });
    expect(sheet.passivePerception.value).toBe(13);
    // 10 + 2 (con 14) at level 1, then 6 + 2 twice.
    expect(sheet.hitPoints.max.value).toBe(28);
    expect(sheet.hitPoints.hitDice).toEqual([{ die: "D10", count: 3 }]);
    expect(sheet.armorClass.value).toBe(12);
    expect(sheet.speed.walk?.value).toBe(30);
  });

  it("takes rolls, effects and overrides, and counts a second class's levels without the first-level value", () => {
    const sheet = computeSheet(
      input({
        classes: [
          { hitDie: "D10", level: 2, firstLevelHitPoints: 10, fixedHitPointsPerLevel: 6, hitPointRolls: [9] },
          { hitDie: "D6", level: 1, firstLevelHitPoints: 6, fixedHitPointsPerLevel: 4, hitPointRolls: [] },
        ],
        totals: { modifiers: { ac: 1, "hp.max": 3, speed: 10 }, baseValues: { ac: 15 }, grants: [{ grantType: "SENSE", value: "DARKVISION:60" }], advantages: [] },
        overrides: { initiative: 5 },
      }),
    );

    // 10+1, 9+1, 4+1 and 3 from effects.
    expect(sheet.hitPoints.max.value).toBe(29);
    expect(sheet.hitPoints.hitDice).toEqual([{ die: "D10", count: 2 }, { die: "D6", count: 1 }]);
    expect(sheet.armorClass).toMatchObject({ value: 16, computed: 16, overridden: false });
    expect(sheet.initiative).toMatchObject({ value: 5, computed: 2, overridden: true });
    expect(sheet.speed.walk?.value).toBe(40);
    expect(sheet.senses).toEqual([{ sense: "DARKVISION", range: 60 }]);
  });

  it("adds bonuses on ability checks and single skills to skills, passive perception and initiative", () => {
    const sheet = computeSheet(
      input({
        totals: {
          modifiers: { "check.dex": 1, "check.wis": 1, "skill.sleight-of-hand": 5 },
          baseValues: {},
          grants: [],
          advantages: [],
        },
      }),
    );

    expect(sheet.skills.find((row) => row.skill === "sleight-of-hand")).toMatchObject({ value: 8 });
    expect(sheet.skills.find((row) => row.skill === "stealth")).toMatchObject({ value: 3 });
    expect(sheet.skills.find((row) => row.skill === "athletics")).toMatchObject({ value: 2 });
    expect(sheet.passivePerception.value).toBe(12);
    expect(sheet.initiative.value).toBe(3);
  });

  it("rounds effect amounts down and caps rolls at the class's die", () => {
    const sheet = computeSheet(
      input({
        classes: [{ hitDie: "D6", level: 2, firstLevelHitPoints: 6, fixedHitPointsPerLevel: 4, hitPointRolls: [12] }],
        totals: { modifiers: { "hp.max": 1.5, ac: 0.5 }, baseValues: {}, grants: [], advantages: [] },
      }),
    );

    // 6+1, then the roll counts as 6 (+1), and 1 from the effect.
    expect(sheet.hitPoints.max.value).toBe(15);
    expect(sheet.armorClass.value).toBe(12);
  });
});

