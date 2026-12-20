import { describe, expect, it } from "vitest";

import { randomName } from "@/modules/characters/random/names";
import { abilityOrder, allocateInOrder, misfit, pick, pickSome, scoresInOrder, skillWeight, UNTRAINED } from "@/modules/characters/random/picks";

const first = () => 0;
const last = () => 0.999;
const sword = { category: "WEAPON", assetId: "sword", armorCategory: null, weaponCategory: "MARTIAL", weaponCombatType: "MELEE", weaponProperties: ["HEAVY"], damageDiceCount: 2 };
const armor = (armorCategory: string) => ({ ...sword, category: "ARMOR", armorCategory, weaponCategory: null });
const scores = { str: 8, dex: 16, con: 14, int: 10, wis: 12, cha: 13 };

describe("picking at random", () => {
  it("takes nothing of weight 0 and nothing twice", () => {
    expect(pick(["a", "b"], first, (entry) => (entry === "a" ? 0 : 1))).toBe("b");
    expect(pickSome(["a", "b", "c"], 5, last).sort()).toEqual(["a", "b", "c"]);
    expect(pick([], first)).toBeUndefined();
  });

  it("puts the highest scores on the class's abilities, then Constitution", () => {
    const both = abilityOrder({ combinationMode: "ALL", abilities: ["dex", "wis"] }, last);

    expect(both.slice(0, 3)).toEqual(["dex", "wis", "con"]);
    expect(new Set(both).size).toBe(6);
    expect(scoresInOrder(both)).toMatchObject({ dex: 15, wis: 14, con: 13 });
    expect(abilityOrder({ combinationMode: "ANY", abilities: ["str", "dex"] }, first).slice(0, 2)).toEqual(["str", "con"]);
  });

  it("spends every point an increase allows on what matters most", () => {
    const order = abilityOrder({ combinationMode: "ALL", abilities: ["cha"] }, first);

    expect(allocateInOrder(["str", "dex", "con"], { total: 3, maximumPerAbility: 2 }, order)).toEqual({ con: 2, dex: 1 });
    expect(skillWeight("persuasion", order)).toBeGreaterThan(skillWeight("athletics", order));
  });
});

describe("equipment that suits", () => {
  it("needs the training", () => {
    expect(misfit(sword, { scores, small: false, trained: new Set(["simple"]) })).toBe(UNTRAINED);
    expect(misfit(sword, { scores, small: false, trained: new Set(["sword"]) })).toBeLessThan(UNTRAINED);
  });

  it("keeps the weak out of heavy armor", () => {
    const wearer = { scores, small: false, trained: new Set(["light", "medium", "heavy"]) };

    expect(misfit(armor("HEAVY"), wearer)).toBeGreaterThan(misfit(armor("LIGHT"), wearer));
    expect(misfit(armor("HEAVY"), { ...wearer, scores: { ...scores, str: 15 } })).toBe(0);
  });
});

it("names species it doesn't know like humans", () => {
  expect(randomName("made-up", first)).toBe(randomName("human", first));
});
