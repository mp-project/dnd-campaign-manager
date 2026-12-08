import { StatBlockSchema } from "#src/modules/actors/domain/dto/StatBlockDto";
import { abilityModifier, averageHitPoints, deriveStatBlock } from "#src/modules/actors/domain/StatBlock";
import { CHALLENGE_RATING_CODES, CHALLENGE_RATINGS, challengeValue } from "#core/rules/vocabulary";

describe("stat blocks", () => {
  it("compute modifiers and average hit points as stat blocks print them", () => {
    expect([1, 8, 9, 10, 11, 12, 30].map(abilityModifier)).toEqual([-5, -1, -1, 0, 0, 1, 10]);
    expect(averageHitPoints("2d6")).toBe(7);
    expect(averageHitPoints("7d8 + 14")).toBe(45);
    expect(averageHitPoints("1d4 - 5")).toBe(1);
    expect(averageHitPoints("seven")).toBeNull();
  });

  it("fill a new stat block with defaults", () => {
    const block = StatBlockSchema.parse({});

    expect(block).toMatchObject({
      size: "MEDIUM",
      creatureType: "HUMANOID",
      speeds: [{ mode: "WALK", feet: 30, hover: false }],
      languages: { entries: [], telepathyFeet: null, note: null },
      combat: { armorClass: null, hitPointFormula: null },
    });
    expect(block.abilities.str).toEqual({ score: 10, savingThrowProficient: false, savingThrowOverride: null });
  });

  it("derive saving throws, skills, passive perception and combat values", () => {
    const block = StatBlockSchema.parse({
      abilities: {
        str: { score: 8 },
        dex: { score: 14, savingThrowProficient: true },
        con: { score: 10 },
        int: { score: 10 },
        wis: { score: 12, savingThrowOverride: 5 },
        cha: { score: 8 },
      },
      skills: [
        { skill: "stealth", proficiency: "EXPERTISE" },
        { skill: "perception" },
        { skill: "athletics", proficiency: "HALF" },
      ],
      combat: { hitPointFormula: "2d6" },
    });
    const derived = deriveStatBlock(block, { proficiencyBonus: 3 });

    expect(derived.abilities.dex).toEqual({ score: 14, modifier: 2, savingThrow: 5 });
    expect(derived.abilities.wis.savingThrow).toBe(5);
    expect(derived.skills).toEqual([
      { skill: "stealth", bonus: 8 },
      { skill: "perception", bonus: 4 },
      { skill: "athletics", bonus: 0 },
    ]);
    expect(derived).toMatchObject({ armorClass: 12, hitPoints: 7, initiative: 2, passivePerception: 14, proficiencyBonus: 3 });
  });

  it("let given values win over computed ones", () => {
    const block = StatBlockSchema.parse({
      combat: { armorClass: 15, hitPointMaximum: 30, hitPointFormula: "2d6", initiativeBonus: 4, proficiencyBonus: 5 },
      skills: [{ skill: "perception", bonusOverride: 7 }],
    });

    expect(deriveStatBlock(block, { proficiencyBonus: 2 })).toMatchObject({
      armorClass: 15,
      hitPoints: 30,
      initiative: 4,
      proficiencyBonus: 5,
      passivePerception: 17,
    });
  });

  it("refuse entries that don't belong together", () => {
    const issues = (input: unknown) =>
      StatBlockSchema.safeParse(input).error?.issues.map((issue) => issue.path.join(".")) ?? [];

    expect(issues({ speeds: [{ mode: "WALK", feet: 30, hover: true }] })).toEqual(["speeds.0.hover"]);
    expect(issues({ defenses: [{ type: "CONDITION_IMMUNITY", target: "FIRE" }] })).toEqual(["defenses.0.target"]);
    expect(issues({ skills: [{ skill: "arcana" }, { skill: "arcana" }] })).toEqual(["skills"]);
    expect(issues({ combat: { hitPointFormula: "2w6" } })).toEqual(["combat.hitPointFormula"]);
    expect(
      issues({
        traits: [
          { key: "bite", kind: "ACTION", name: "Bite", attack: { type: "MELEE_WEAPON", toHit: 4, damage: [{ dice: 1, faces: 6, damageType: "PIERCING" }] } },
          { key: "sting", kind: "TRAIT", name: "Sting", legendaryCost: 2 },
        ],
      }),
    ).toEqual(["traits.0.attack.reachFeet", "traits.1.legendaryCost"]);
  });

  it("order challenge ratings and give each its experience and proficiency bonus", () => {
    expect(CHALLENGE_RATING_CODES.slice(0, 6)).toEqual(["0", "1/8", "1/4", "1/2", "1", "2"]);
    expect(CHALLENGE_RATING_CODES.at(-1)).toBe("30");
    expect(challengeValue("1/4")).toBe(0.25);
    expect(CHALLENGE_RATINGS["5"]).toEqual({ experience: 1_800, proficiencyBonus: 3 });
  });
});
