import { describe, expect, it } from "vitest";

import { blankForm, changesOf, createBodyOf, inCents, type ItemForm } from "@/modules/items/itemEditing";

const longsword = (): ItemForm => ({
  ...blankForm(),
  name: " Langschwert ",
  category: "WEAPON",
  weaponCategory: "MARTIAL",
  weaponCombatType: "MELEE",
  damageMode: "DICE",
  damageDiceCount: "1",
  damageDiceFaces: "8",
  damageType: "SLASHING",
  weaponProperties: ["VERSATILE"],
  versatileDiceFaces: "10",
  costAmount: "15",
  weight: "3,5",
});

describe("item editing", () => {
  it("creates with the fields of the category only, numbers parsed and empty ones left out", () => {
    const body = createBodyOf(longsword());

    expect(body).toMatchObject({
      name: "Langschwert",
      category: "WEAPON",
      weaponCategory: "MARTIAL",
      damageDiceCount: 1,
      damageDiceFaces: 8,
      versatileDiceFaces: 10,
      costAmount: 15,
      costCurrency: "GP",
      weight: 3.5,
      isMagical: false,
      magicBonus: 0,
    });
    expect(body).not.toHaveProperty("armorCategory");
    expect(body).not.toHaveProperty("rangeNormal");
    expect(body).not.toHaveProperty("rarity");
  });

  it("gives shields their fixed values and plain categories none of the typed columns", () => {
    expect(createBodyOf({ ...blankForm(), name: "Schild", category: "SHIELD", baseArmorClass: "2" })).toMatchObject({
      armorCategory: "SHIELD",
      baseArmorClass: 2,
      dexterityMode: "NONE",
    });
    const gear = createBodyOf({ ...longsword(), category: "ADVENTURING_GEAR" });
    expect(gear).not.toHaveProperty("weaponCategory");
    expect(gear).not.toHaveProperty("magicBonus");
  });

  it("sends the open base and the bonus of a magic item, and empties both without it", () => {
    const base = { category: "WEAPON" as const, weaponCategories: [], combatTypes: ["MELEE" as const], armorCategories: [], itemAssetIds: [] };
    const sword: ItemForm = { ...blankForm(), name: "Waffe +1", category: "MAGIC_ITEM", magicItemType: "WEAPON", rarity: "UNCOMMON", magicBonus: "1", baseItem: base };

    expect(createBodyOf(sword)).toMatchObject({ magicBonus: 1, baseItem: base });
    expect(changesOf({ ...sword, baseItem: null }, sword)).toEqual({ magicBonus: 0, baseItem: null });
  });

  it("empties the values of the old category when the category changes", () => {
    const before = longsword();
    const changes = changesOf({ ...before, category: "ARMOR", armorCategory: "MEDIUM", baseArmorClass: "15", dexterityMode: "CAPPED", dexterityCap: "2" }, before);

    expect(changes).toMatchObject({
      category: "ARMOR",
      weaponCategory: null,
      damageDiceCount: null,
      damageType: null,
      versatileDiceFaces: null,
      weaponProperties: [],
      armorCategory: "MEDIUM",
      baseArmorClass: 15,
      dexterityCap: 2,
    });
    expect(changes).not.toHaveProperty("name");
  });

  it("empties the magic fields when magic is switched off", () => {
    const magic: ItemForm = { ...longsword(), isMagical: true, magicItemType: "WEAPON", rarity: "RARE", magicBonus: "1", attunementMode: "REQUIRED", attunementPrerequisite: "Paladin", chargesMaximum: "3" };
    const changes = changesOf({ ...magic, isMagical: false }, magic);

    expect(changes).toEqual({
      isMagical: false,
      magicItemType: null,
      rarity: null,
      magicBonus: 0,
      attunementMode: "NONE",
      attunementPrerequisite: null,
      chargesMaximum: null,
    });
  });

  it("sends nothing for values typed back to what was stored", () => {
    const before = longsword();
    expect(changesOf({ ...before, name: "Langschwert", weight: "3.5" }, before)).toEqual({});
  });
});

describe("amounts", () => {
  it("takes two decimals despite floating point, but not three", () => {
    for (const value of [0, 0.07, 0.29, 0.57, 1.15, 2.3, 100_000]) expect(inCents(value)).toBe(true);
    for (const value of [0.001, 2.305, 1 / 3]) expect(inCents(value)).toBe(false);
  });
});
