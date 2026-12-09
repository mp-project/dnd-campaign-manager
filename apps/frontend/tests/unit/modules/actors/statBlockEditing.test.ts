import { describe, expect, it } from "vitest";

import { abilityModifier, averageHitPoints, deriveStatBlock, type StatBlockValues } from "@/modules/actors/model";
import {
  blankStatBlockForm,
  blankTrait,
  changedStatBlockParts,
  checkStatBlock,
  liveDerived,
  proficiencyBonusOfLevel,
  statBlockFormOf,
  statBlockValuesOf,
} from "@/modules/actors/statBlockEditing";

const stored: StatBlockValues = {
  size: "LARGE",
  creatureType: "BEAST",
  creatureSubtype: null,
  alignment: "UNALIGNED",
  abilities: {
    str: { score: 19, savingThrowProficient: false, savingThrowOverride: null },
    dex: { score: 10, savingThrowProficient: false, savingThrowOverride: null },
    con: { score: 16, savingThrowProficient: true, savingThrowOverride: null },
    int: { score: 2, savingThrowProficient: false, savingThrowOverride: null },
    wis: { score: 13, savingThrowProficient: false, savingThrowOverride: 4 },
    cha: { score: 7, savingThrowProficient: false, savingThrowOverride: null },
  },
  skills: [{ skill: "perception", proficiency: "PROFICIENT", bonusOverride: null }],
  speeds: [
    { mode: "WALK", feet: 40, hover: false },
    { mode: "CLIMB", feet: 30, hover: false },
  ],
  senses: [{ type: "DARKVISION", feet: 60, note: null }],
  languages: { entries: [{ code: "common", understandsOnly: true }], telepathyFeet: null, note: null },
  defenses: [
    { type: "RESISTANCE", target: "COLD", note: null },
    { type: "CONDITION_IMMUNITY", target: "FRIGHTENED", note: null },
  ],
  combat: {
    armorClass: 11,
    armorClassNote: "natürliche Rüstung",
    hitPointFormula: "5d10 + 15",
    hitPointMaximum: null,
    initiativeBonus: null,
    proficiencyBonus: null,
    legendaryActions: null,
  },
  traits: [
    {
      key: "bite",
      kind: "ACTION",
      name: "Biss",
      description: "",
      attack: {
        type: "MELEE_WEAPON",
        toHit: 6,
        reachFeet: 5,
        rangeFeet: null,
        longRangeFeet: null,
        damage: [{ dice: 1, faces: 8, bonus: 4, damageType: "PIERCING" }],
      },
      recharge: null,
      usesPerDay: null,
      legendaryCost: null,
    },
  ],
} as unknown as StatBlockValues;

describe("stat block editing", () => {
  it("derives values as the backend does", () => {
    expect([1, 8, 9, 10, 11, 12, 30].map(abilityModifier)).toEqual([-5, -1, -1, 0, 0, 1, 10]);
    expect(averageHitPoints("7d8 + 14")).toBe(45);
    expect(averageHitPoints("1d4 - 5")).toBe(1);
    expect(averageHitPoints("seven")).toBeNull();
    const derived = deriveStatBlock(stored, { proficiencyBonus: 2 });
    expect(derived.abilities.con.savingThrow).toBe(5);
    expect(derived.abilities.wis.savingThrow).toBe(4);
    expect(derived.skills).toEqual([{ skill: "perception", bonus: 3 }]);
    expect(derived).toMatchObject({ armorClass: 11, hitPoints: 42, initiative: 0, passivePerception: 13, proficiencyBonus: 2 });
  });

  it("gives back the stored stat block unchanged after a round through the form", () => {
    expect(statBlockValuesOf(statBlockFormOf(stored))).toEqual(stored);
  });

  it("sends only the parts that changed, each whole", () => {
    const base = statBlockFormOf(stored);
    const form = statBlockFormOf(stored);
    expect(changedStatBlockParts(form, base)).toEqual({});

    form.abilities.str.score = "20";
    form.speeds.FLY.feet = "60";
    form.speeds.FLY.hover = true;
    const changes = changedStatBlockParts(form, base);
    expect(Object.keys(changes).sort()).toEqual(["abilities", "speeds"]);
    expect(changes.speeds).toEqual([
      { mode: "WALK", feet: 40, hover: false },
      { mode: "FLY", feet: 60, hover: true },
      { mode: "CLIMB", feet: 30, hover: false },
    ]);
  });

  it("reads dice as typed in German and leaves attacks off traits", () => {
    const form = blankStatBlockForm();
    form.combat.hitPointFormula = "2W8 + 2";
    const trait = blankTrait("TRAIT", form.traits);
    trait.name = "Scharfe Sinne";
    trait.hasAttack = true;
    form.traits = [trait];

    const values = statBlockValuesOf(form);
    expect(values.combat.hitPointFormula).toBe("2d8 + 2");
    expect(values.traits[0]?.attack).toBeNull();
    expect(checkStatBlock(form).size).toBe(0);
  });

  it("refuses what the API refuses, at the field", () => {
    const form = blankStatBlockForm();
    form.abilities.str.score = "31";
    form.abilities.dex.score = "";
    form.combat.hitPointFormula = "viele";
    const action = blankTrait("ACTION", []);
    action.hasAttack = true;
    action.attack.type = "RANGED_WEAPON";
    action.attack.rangeFeet = "80";
    action.attack.longRangeFeet = "40";
    action.attack.damage = [];
    form.traits = [action];

    const issues = checkStatBlock(form);
    expect(issues.get("abilities.str.score")?.key).toBe("range");
    expect(issues.get("abilities.dex.score")?.key).toBe("range");
    expect(issues.get("combat.hitPointFormula")?.key).toBe("hitPointFormula");
    expect(issues.get(`traits.${action.key}.name`)?.key).toBe("nameRequired");
    expect(issues.get(`traits.${action.key}.attack.toHit`)?.key).toBe("required");
    expect(issues.get(`traits.${action.key}.attack.longRangeFeet`)?.key).toBe("longRange");
    expect(issues.get(`traits.${action.key}.attack.damage`)?.key).toBe("damageRequired");
  });

  it("shows computed values while typing, unreadable numbers as their default", () => {
    const form = statBlockFormOf(stored);
    form.abilities.dex.score = "16";
    form.combat.hitPointFormula = "5d10";
    form.abilities.str.score = "abc";
    const derived = liveDerived(form, 3);
    expect(derived).toMatchObject({ initiative: 3, armorClass: 11, hitPoints: 27, proficiencyBonus: 3 });
    expect(derived.abilities.str.modifier).toBe(0);
  });

  it("gives the proficiency bonus of a level", () => {
    expect([0, 1, 4, 5, 9, 13, 17, 20].map(proficiencyBonusOfLevel)).toEqual([2, 2, 2, 3, 4, 5, 6, 6]);
  });
});
