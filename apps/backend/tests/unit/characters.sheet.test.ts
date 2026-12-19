import { type SheetAttack, withAttackBonuses } from "#src/modules/characters/domain/CharacterInventory";
import { computeSheet, type SheetInput } from "#src/modules/characters/domain/CharacterSheet";
import { preparedByAbility } from "#src/modules/characters/domain/CharacterSpells";

const input = (patch: Partial<SheetInput> = {}): SheetInput => ({
  abilities: { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 },
  abilityIncreases: {},
  totals: { modifiers: {}, cappedModifiers: [], baseValues: {}, grants: [], advantages: [] },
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
        totals: { modifiers: { ac: 1, "hp.max": 3, speed: 10 }, cappedModifiers: [], baseValues: { ac: 15 }, grants: [{ grantType: "SENSE", value: "DARKVISION:60" }], advantages: [] },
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
          modifiers: { "check.dex": 1, "check.wis": 1, "skill.sleight-of-hand": 5 }, cappedModifiers: [],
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

  it("stops capped increases at their score, lower caps first, and never lowers a score", () => {
    const score = (dex: number, cappedIncreases: SheetInput["cappedIncreases"]) =>
      computeSheet(input({ abilities: { ...input().abilities, dex }, cappedIncreases })).abilities.find((row) => row.ability === "dex")?.score;

    expect(score(19, [{ ability: "dex", amount: 2, maximumScore: 20 }])).toBe(20);
    expect(score(21, [{ ability: "dex", amount: 2, maximumScore: 20 }])).toBe(21);
    expect(
      score(19, [
        { ability: "dex", amount: 1, maximumScore: 30 },
        { ability: "dex", amount: 2, maximumScore: 20 },
      ]),
    ).toBe(21);
  });

  it("stops increases of features at their score and lets higher ones go on from there", () => {
    const score = (dex: number, cappedModifiers: SheetInput["totals"]["cappedModifiers"]) =>
      computeSheet(input({ abilities: { ...input().abilities, dex }, totals: { ...input().totals, cappedModifiers } })).abilities.find((row) => row.ability === "dex")?.score;

    expect(score(19, [{ stat: "ability.dex", amount: 2, maximumScore: 20 }])).toBe(20);
    expect(
      score(19, [
        { stat: "ability.dex", amount: 4, maximumScore: 24 },
        { stat: "ability.dex", amount: 2, maximumScore: 20 },
        { stat: "ability.str", amount: 2, maximumScore: 20 },
      ]),
    ).toBe(24);
  });

  it("adds bonuses by kind of weapon, to the character's spells, and armor class only in worn armor", () => {
    const totals = {
      modifiers: { attack: 1, "attack.ranged": 2, "damage.melee": 3, "spell.dc": 1, "ac.armored": 1 }, cappedModifiers: [],
      baseValues: {},
      grants: [],
      advantages: [],
    };
    const sheet = computeSheet(input({ totals }));
    const attack = (combatType: string, attackBonus: number | null) =>
      ({ combatType, attackBonus, damage: { dice: null, fixed: null, bonus: 2, damageType: null } }) as SheetAttack;

    expect(withAttackBonuses([attack("RANGED", 5), attack("MELEE", null)], sheet.attackBonuses)).toEqual([
      expect.objectContaining({ attackBonus: 8, damage: expect.objectContaining({ bonus: 2 }) }),
      expect.objectContaining({ attackBonus: null, damage: expect.objectContaining({ bonus: 5 }) }),
    ]);
    expect(sheet.spellBonuses).toEqual({ saveDc: 1, attack: 0 });
    expect(sheet.armorClass.value).toBe(12);
    expect(computeSheet(input({ totals, armor: { armorClass: 14, shieldBonus: 0 } })).armorClass.value).toBe(15);
  });

  it("counts values for characters without armor and checks without proficiency only there", () => {
    const totals = {
      modifiers: { "speed.unarmored": 10, "check.unproficient": 1, "check.str.unproficient": 2 }, cappedModifiers: [],
      baseValues: { "ac.unarmored": 15 },
      grants: [],
      advantages: [],
    };
    const proficiencies = [{ proficiencyType: "SKILL" as const, code: "stealth", assetId: null, source: "class" }];
    const bare = computeSheet(input({ totals, proficiencies, armor: { armorClass: null, shieldBonus: 2 } }));
    const armored = computeSheet(input({ totals, proficiencies, armor: { armorClass: 13, shieldBonus: 0 } }));
    const skill = (name: string) => bare.skills.find((row) => row.skill === name)?.value;

    expect([bare.armorClass.value, bare.speed.walk?.value]).toEqual([17, 40]);
    expect([armored.armorClass.value, armored.speed.walk?.value]).toEqual([13, 30]);
    expect([skill("stealth"), skill("acrobatics"), skill("athletics")]).toEqual([4, 3, 4]);
  });

  it("prepares by modifier and class level where the table names no count", () => {
    const share = (multiclassNumerator: number | null, multiclassDenominator: number | null) => ({ multiclassNumerator, multiclassDenominator });

    expect(preparedByAbility(share(1, 1), 5, 3)).toBe(8);
    expect(preparedByAbility(share(1, 2), 5, 3)).toBe(5);
    expect(preparedByAbility(share(1, 2), 2, -1)).toBe(1);
  });

  it("rounds effect amounts down and caps rolls at the class's die", () => {
    const sheet = computeSheet(
      input({
        classes: [{ hitDie: "D6", level: 2, firstLevelHitPoints: 6, fixedHitPointsPerLevel: 4, hitPointRolls: [12] }],
        totals: { modifiers: { "hp.max": 1.5, ac: 0.5 }, cappedModifiers: [], baseValues: {}, grants: [], advantages: [] },
      }),
    );

    // 6+1, then the roll counts as 6 (+1), and 1 from the effect.
    expect(sheet.hitPoints.max.value).toBe(15);
    expect(sheet.armorClass.value).toBe(12);
  });
});

