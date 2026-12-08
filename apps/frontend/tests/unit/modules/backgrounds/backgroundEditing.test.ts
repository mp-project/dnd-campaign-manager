import { describe, expect, it } from "vitest";

import { type BackgroundForm, blankForm, changesOf, checkBackground, remarksOf } from "@/modules/backgrounds/backgroundEditing";
import {
  blankEquipment,
  blankFeatGrant,
  blankProficiency,
  blankTable,
  equipmentOf,
  proficiencyOf,
  spreadRolls,
  tableOf,
} from "@/modules/backgrounds/backgroundParts";
import { blankGrant } from "@/modules/features/grants";

const named = (edition: number | null): BackgroundForm => ({ ...blankForm(edition), name: "Gelehrter" });
const keysOf = (issues: Map<string, { key: string }>) => Object.fromEntries([...issues].map(([path, issue]) => [path, issue.key]));

describe("background form", () => {
  it("starts with the ability rule of the edition", () => {
    expect(blankForm(2024).abilities.mode).toBe("CHOOSE_2024");
    expect(blankForm(2014).abilities.mode).toBe("NONE");
  });

  it("asks for three different abilities from 2024 on", () => {
    const form = named(2024);
    form.abilities.allowed = ["str", "str", ""];
    expect(keysOf(checkBackground(form, 2024))).toEqual({
      "abilities.1.allowed": "duplicate",
      "abilities.2.allowed": "required",
    });
    form.abilities.allowed = ["str", "dex", "con"];
    // Remarks are no checks: saving isn't refused for them.
    const issues = [...checkBackground(form, 2024).values()].map((issue) => issue.key);
    expect(issues).not.toEqual(expect.arrayContaining(["twoSkills"]));
    expect([...checkBackground(form, 2024).keys()].some((path) => path.startsWith("proficiencyGrants") || path.startsWith("featGrants"))).toBe(false);
  });

  it("refuses the rules of the other edition", () => {
    const old = named(2014);
    old.abilities.mode = "CHOOSE_2024";
    old.abilities.allowed = ["str", "dex", "con"];
    expect(keysOf(checkBackground(old, 2014))).toEqual({ abilityMode: "abilityChooseBefore2024" });

    const current = { ...named(2024), customizationMode: "RULESET_CUSTOMIZABLE" as const };
    current.abilities.allowed = ["str", "dex", "con"];
    current.featGrants = [{ ...blankFeatGrant([], ["GENERAL"]), selectionMode: "CHOOSE" }];
    expect(keysOf(checkBackground(current, 2024))).toEqual({
      customizationMode: "customizeBefore2024",
      "featGrants.0.categories": "originOnly",
    });
  });

  it("checks proficiencies like the API", () => {
    const form = named(2014);
    form.proficiencyGrants = [
      blankProficiency([]),
      { ...blankProficiency([{ key: "proficiency_1" }]), selectionMode: "CHOOSE", choiceCount: "3", options: [{ code: "arcana", assetId: null }, { code: "history", assetId: null }] },
      { ...blankProficiency([{ key: "proficiency_1" }, { key: "proficiency_2" }]), type: "LANGUAGE", selectionMode: "CHOOSE", choiceCount: "2" },
    ];
    expect(keysOf(checkBackground(form, 2014))).toEqual({
      "proficiencyGrants.0.options": "optionsNeeded",
      "proficiencyGrants.1.choiceCount": "countAboveOptions",
    });
  });

  it("sends tools as items and names only for other kinds", () => {
    expect(
      proficiencyOf({ key: "tools", type: "TOOL", selectionMode: "FIXED", choiceCount: "", options: [{ code: null, assetId: "item-1" }] }, 0),
    ).toEqual({ key: "tools", type: "TOOL", selectionMode: "FIXED", choiceCount: null, displayOrder: 0, options: [{ code: null, assetId: "item-1" }] });
  });

  it("empties coins of a package of items and entries of coins", () => {
    const items = { ...blankEquipment([]), currency: { CP: "", SP: "", EP: "", GP: "15", PP: "" } };
    expect(equipmentOf(items, 0).currency).toBeNull();
    const coins = { ...items, optionType: "CURRENCY" as const, entries: [{ key: "entry_1", kind: "ITEM" as const, itemAssetId: "rope", quantity: "1", categories: [], toolCategories: [], itemAssetIds: [] }] };
    expect(equipmentOf(coins, 1)).toMatchObject({ currency: { GP: 15 }, entries: [] });
  });

  it("asks a roll table to cover every result once", () => {
    const form = named(2014);
    const table = { ...blankTable([]), title: "Ideale", rollDie: "6", options: [1, 2, 3, 4].map((n) => ({ rollMin: "", rollMax: "", text: `Ideal ${n}` })) };
    spreadRolls(table);
    expect(table.options.map((option) => `${option.rollMin}-${option.rollMax}`)).toEqual(["1-2", "3-4", "5-5", "6-6"]);
    form.promptTables = [table];
    expect(checkBackground(form, 2014).size).toBe(0);

    table.options[2]!.rollMax = "6";
    expect(keysOf(checkBackground(form, 2014))).toEqual({ "promptTables.0.options": "rollsOverlap" });
    table.options[2]!.rollMax = "5";
    table.options[3]!.rollMin = "7";
    table.options[3]!.rollMax = "7";
    expect(keysOf(checkBackground(form, 2014))["promptTables.0.options.3.rollMin"]).toBe("range");
  });

  it("sends a table without a die without ranges", () => {
    expect(tableOf({ ...blankTable([]), title: "Makel", options: [{ rollMin: "1", rollMax: "1", text: "Gierig" }] }, 0).options).toEqual([
      { rollMin: null, rollMax: null, text: "Gierig" },
    ]);
  });

  it("sends every definition part when one changes", () => {
    const base = named(2014);
    const form: BackgroundForm = { ...structuredClone(base), featureGrants: [{ ...blankGrant([]), featureAssetId: "feature-1" }] };
    const changes = changesOf(form, base);
    expect(Object.keys(changes).sort()).toEqual(
      ["abilityRule", "equipmentOptions", "featGrants", "featureGrants", "promptTables", "proficiencyGrants", "sections"].sort(),
    );
    expect(changesOf({ ...structuredClone(base), name: "Weiser" }, base)).toEqual({ name: "Weiser" });
  });
});

describe("remarksOf", () => {
  const skills = (codes: string[]) => ({ key: "skills", type: "SKILL" as const, selectionMode: "FIXED" as const, choiceCount: "", options: codes.map((code) => ({ code, assetId: null })) });
  const tool = { key: "tool", type: "TOOL" as const, selectionMode: "CHOOSE" as const, choiceCount: "1", options: [] };

  it("reminds a 2024 background of two skills, one tool and an origin feat, without blocking it", () => {
    const form = named(2024);
    expect(remarksOf(form, 2024).map((remark) => remark.key)).toEqual(["twoSkills", "oneTool", "originFeat"]);
    // Remarks are no checks: saving isn't refused for them.
    const issues = [...checkBackground(form, 2024).values()].map((issue) => issue.key);
    expect(issues).not.toEqual(expect.arrayContaining(["twoSkills"]));
    expect([...checkBackground(form, 2024).keys()].some((path) => path.startsWith("proficiencyGrants") || path.startsWith("featGrants"))).toBe(false);

    const complete: BackgroundForm = {
      ...form,
      proficiencyGrants: [skills(["INSIGHT", "RELIGION"]), tool],
      featGrants: [{ key: "feat", selectionMode: "FIXED", featAssetId: "11111111-1111-4111-8111-111111111111", categories: [], featAssetIds: [] }],
    };
    expect(remarksOf(complete, 2024)).toEqual([]);
  });

  it("says nothing before 2024 or while the edition is unknown", () => {
    expect(remarksOf(named(2014), 2014)).toEqual([]);
    expect(remarksOf(named(null), null)).toEqual([]);
  });
});
