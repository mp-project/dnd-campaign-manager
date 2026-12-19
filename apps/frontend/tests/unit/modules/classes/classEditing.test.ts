import { describe, expect, it } from "vitest";

import type { FullClass } from "@/modules/classes/api";
import { blankForm, changesOf, checkClass, type ClassForm, createBodyOf } from "@/modules/classes/classEditing";
import { blankChoice, blankEntry, blankEquipment, blankProficiency, blankTrack, definitionFormOf, definitionOf } from "@/modules/classes/classParts";

const FEATURE = "11111111-1111-4111-8111-111111111111";
const ITEM = "22222222-2222-4222-8222-222222222222";
const LIST = "33333333-3333-4333-8333-333333333333";

const levels = (maximum: number, grants: Record<number, unknown[]> = {}) =>
  Array.from({ length: maximum }, (_, index) => ({ level: index + 1, featureGrants: grants[index + 1] ?? [] }));

/** A stored class as the API answers it, with every part filled. */
function storedClass(): FullClass {
  return {
    primaryAbilities: { combinationMode: "ANY", abilities: ["str", "dex"] },
    proficiencies: [
      { key: "saves", acquisitionMode: "STARTING_CLASS", proficiencyType: "SAVING_THROW", selectionMode: "FIXED", choiceCount: null, displayOrder: 0, options: [{ code: "str", assetId: null }, { code: "con", assetId: null }] },
      { key: "skills", acquisitionMode: "STARTING_CLASS", proficiencyType: "SKILL", selectionMode: "CHOOSE", choiceCount: 2, displayOrder: 1, options: [{ code: "athletics", assetId: null }, { code: "survival", assetId: null }] },
      { key: "tools", acquisitionMode: "MULTICLASS", proficiencyType: "TOOL", selectionMode: "FIXED", choiceCount: null, displayOrder: 2, options: [{ code: null, assetId: ITEM }] },
    ],
    startingEquipment: [
      {
        code: "option_a",
        name: "A",
        optionType: "MIXED",
        currencyAmount: 10,
        currencyCode: "GP",
        displayOrder: 0,
        entries: [
          { entryType: "FIXED_ITEM", itemAssetId: ITEM, quantity: 2, choiceGroup: "group_1", choiceCount: null, typedFilter: null },
          { entryType: "ITEM_CHOICE", itemAssetId: null, quantity: 1, choiceGroup: "group_1", choiceCount: 1, typedFilter: { categories: ["WEAPON"], codes: [] } },
          { entryType: "TOOL_CHOICE", itemAssetId: null, quantity: 1, choiceGroup: null, choiceCount: 1, typedFilter: { categories: ["ARTISANS_TOOLS"], codes: [] } },
        ],
      },
    ],
    progressionTracks: [
      { key: "rages", label: "Kampfrausch", valueType: "INTEGER", unit: null, displayOrder: 0, values: [{ level: 1, value: 2 }, { level: 3, value: 3 }] },
      { key: "die", label: "Würfel", valueType: "DIE", unit: null, displayOrder: 1, values: [{ level: 1, value: { count: 1, faces: 6 } }] },
    ],
    levels: levels(20, {
      1: [
        {
          key: "rage",
          featureAssetId: FEATURE,
          grantOperation: "GRANT",
          targetFeatureAssetId: null,
          isRequired: true,
          choiceKey: null,
          displayOrder: 0,
          bindings: [
            { parameterKey: "uses", bindingSource: "PROGRESSION_TRACK", staticValue: null, choiceKey: null, trackKey: "rages", contextKey: null },
            { parameterKey: "bonus", bindingSource: "CONTEXT", staticValue: null, choiceKey: null, trackKey: null, contextKey: "level.class" },
          ],
        },
      ],
    }),
    choices: [
      { key: "subclass", level: 3, grantKey: null, choiceType: "SUBCLASS", minimumSelections: 1, maximumSelections: 1, countTrackKey: null, replacementPolicy: "NONE", optionFilter: { assetTypes: ["SUBCLASS"] }, displayOrder: 0, options: [] },
      { key: "style", level: 1, grantKey: "rage", choiceType: "FIGHTING_STYLE", minimumSelections: 1, maximumSelections: 1, countTrackKey: null, replacementPolicy: "ON_LEVEL_UP", optionFilter: { assetTypes: ["FEAT"] }, displayOrder: 1, options: [{ code: "defense", label: "Verteidigung", linkedAssetId: null }] },
    ],
    spellcasting: {
      castingType: "HALF",
      spellcastingAbility: "wis",
      unlockLevel: 2,
      preparationMode: "PREPARED",
      spellListAssetId: LIST,
      ritualMode: null,
      multiclassNumerator: 1,
      multiclassDenominator: 2,
      multiclassRounding: "UP",
      levels: [
        { level: 2, cantripsKnown: null, spellsKnown: null, preparedSpells: 2, spellSlots: [2], pactSlots: null, pactSlotLevel: null },
        { level: 5, cantripsKnown: null, spellsKnown: null, preparedSpells: 4, spellSlots: [4, 2], pactSlots: null, pactSlotLevel: null },
      ],
    },
    multiclass: { combinationMode: "ANY", abilityRequirements: [{ ability: "str", minimum: 13 }, { ability: "dex", minimum: 13 }] },
  } as unknown as FullClass;
}

const definition = (stored: FullClass) => definitionOf(definitionFormOf(stored), 20, 3);
const issuesOf = (form: ClassForm) => Object.fromEntries([...checkClass(form)].map(([path, issue]) => [path, issue.key]));

describe("class editing", () => {
  it("sends a stored definition back as it was", () => {
    const stored = storedClass();
    const sent = definition(stored);
    expect(sent.primaryAbilities).toEqual(stored.primaryAbilities);
    expect(sent.proficiencies).toEqual(stored.proficiencies);
    expect(sent.startingEquipment).toEqual(stored.startingEquipment);
    expect(sent.progressionTracks).toEqual(stored.progressionTracks);
    expect(sent.levels).toEqual(stored.levels);
    expect(sent.choices).toEqual(stored.choices);
    expect(sent.spellcasting).toEqual(stored.spellcasting);
    expect(sent.multiclass).toEqual(stored.multiclass);
  });

  it("sends every definition part once one of them changed", () => {
    const base = { ...blankForm(), name: "Test", primaryAbilities: ["str" as const] };
    const form: ClassForm = { ...structuredClone(base), tracks: [{ ...blankTrack([]), label: "Wut", values: { 1: "2" } }] };
    const changes = changesOf(form, base);
    expect(Object.keys(changes).sort()).toEqual(
      ["choices", "levels", "maximumLevel", "multiclass", "primaryAbilities", "proficiencies", "progressionTracks", "spellcasting", "startingEquipment", "subclassSelectionLevel"].sort(),
    );
    expect(changes.progressionTracks?.[0]?.values).toEqual([{ level: 1, value: 2 }]);
    expect(changesOf(base, base)).toEqual({});
  });

  it("creates a class with every level and the subclass choice at its level", () => {
    const body = createBodyOf({ ...blankForm(), name: "Test", primaryAbilities: ["int"], maximumLevel: "10", subclassSelectionLevel: "2" }) as ReturnType<typeof definitionOf>;
    expect(body.levels.map((level) => level.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(body.choices).toEqual([expect.objectContaining({ choiceType: "SUBCLASS", level: 2, minimumSelections: 1, maximumSelections: 1, options: [] })]);
    expect("spellcasting" in body).toBe(false);
  });

  it("leaves out what no longer applies", () => {
    const form = { ...blankForm(), name: "Test", primaryAbilities: ["str" as const] };
    const rule = { ...blankProficiency([]), selectionMode: "FIXED" as const, choiceCount: "2", options: [{ code: "athletics", assetId: null }] };
    const option = { ...blankEquipment([]), optionType: "EQUIPMENT" as const, currencyAmount: "5", currencyCode: "GP" as const, entries: [{ ...blankEntry([]), itemAssetId: ITEM, choiceCount: "3", categories: ["WEAPON"] }] };
    form.proficiencies = [rule];
    form.equipment = [option];
    const sent = definitionOf(form, 20, 3);
    expect(sent.proficiencies[0]?.choiceCount).toBeNull();
    expect(sent.startingEquipment[0]).toMatchObject({ currencyAmount: null, currencyCode: null });
    expect(sent.startingEquipment[0]?.entries[0]).toMatchObject({ itemAssetId: ITEM, choiceCount: null, typedFilter: null, choiceGroup: null });
  });

  it("names what the API would refuse at the field", () => {
    const form = { ...blankForm(), firstLevelHitPoints: "0", subclassSelectionLevel: "25" };
    form.proficiencies = [{ ...blankProficiency([]), choiceCount: "3", options: [{ code: "athletics", assetId: null }] }];
    form.tracks = [{ ...blankTrack([]), label: "Würfel", valueType: "DIE", values: { 2: "3W7" } }];
    form.choices = [{ ...blankChoice([]), minimum: "2", maximum: "1" }];
    form.casting = { ...form.casting, castingType: "FULL", ability: "", numerator: "2", denominator: "1", rounding: "DOWN" };
    expect(issuesOf(form)).toEqual({
      name: "nameRequired",
      firstLevelHitPoints: "range",
      subclassSelectionLevel: "range",
      primaryAbilities: "abilityRequired",
      "proficiencies.0.choiceCount": "moreThanOptions",
      "tracks.0.values.2": "die",
      "choices.0.minimum": "minimumAboveMaximum",
      "choices.0.options": "choiceOptionsRequired",
      "casting.ability": "required",
      "casting.numerator": "shareAboveOne",
    });
  });

  it("makes a choice asked for by a feature at that feature's level", () => {
    const form = definitionFormOf(storedClass());
    form.grants[0]!.level = "2";
    const choice = definitionOf(form, 20, 3).choices.find((entry) => entry.key === "style");
    expect(choice?.level).toBe(2);
  });
});
