import { describe, expect, it } from "vitest";

import { blankChoice, blankTrack } from "@/modules/classes/classParts";
import { blankGrant } from "@/modules/features/grants";
import {
  blankSpellGrant,
  blankSubclassForm,
  checkSubclass,
  createSubclassBodyOf,
  type SubclassClass,
  subclassChangesOf,
  type SubclassForm,
} from "@/modules/classes/subclassEditing";

const CLASS_ID = "44444444-4444-4444-8444-444444444444";
const FEATURE = "11111111-1111-4111-8111-111111111111";
const SPELL = "55555555-5555-4555-8555-555555555555";
const BASE: SubclassClass = { id: CLASS_ID, name: "Barbar", maximumLevel: 20, selectionLevel: 3, casts: false };

/** A subclass with a feature at 3 and 6, a column and a spell at 3. */
function filled(): SubclassForm {
  const form = blankSubclassForm(BASE);
  form.name = "Pfad des Berserkers";
  form.grants = [
    { ...blankGrant([]), key: "frenzy", featureAssetId: FEATURE, level: "3", choiceKey: "", isRequired: true },
    { ...blankGrant([{ key: "frenzy" }]), key: "mindless", featureAssetId: FEATURE, level: "6", choiceKey: "", isRequired: true },
  ];
  form.tracks = [{ ...blankTrack([]), label: "Raserei", values: { 3: "2", 6: "3" } }];
  return form;
}

describe("subclass editing", () => {
  it("starts at the class's subclass level and sends levels only where the subclass grants something", () => {
    const form = filled();
    expect(form.selectionLevel).toBe("3");
    const body = createSubclassBodyOf(form, CLASS_ID) as Record<string, unknown>;

    expect(body.classId).toBe(CLASS_ID);
    expect((body.levels as { level: number; featureGrants: unknown[] }[]).map((level) => [level.level, level.featureGrants.length])).toEqual([
      [3, 1],
      [6, 1],
    ]);
    expect(body.progressionTracks).toEqual([expect.objectContaining({ label: "Raserei", values: [{ level: 3, value: 2 }, { level: 6, value: 3 }] })]);
    expect(body.spellcasting).toBeUndefined();
    expect(body.spellGrants).toEqual([]);
  });

  it("sends every definition part once one of them changed", () => {
    const base = filled();
    const form = filled();
    form.spells = [{ ...blankSpellGrant([], "3"), spellAssetId: SPELL }];
    const changes = subclassChangesOf(form, base);

    expect(Object.keys(changes).sort()).toEqual(["choices", "levels", "progressionTracks", "spellGrants", "spellcasting"]);
    expect(subclassChangesOf(filled(), base)).toEqual({});
  });

  it("keeps everything between the subclass level and the class's highest level", () => {
    const form = filled();
    form.grants[0]!.level = "2";
    form.choices = [{ ...blankChoice([]), level: "1", options: [{ code: "a", label: "A", linkedAssetId: null }] }];
    const issues = checkSubclass(form, false);

    expect(issues.get("grants.0.level")).toEqual({ key: "range", params: { min: 3, max: 20 } });
    expect(issues.get("choices.0.level")).toEqual({ key: "range", params: { min: 3, max: 20 } });
  });

  it("refuses own spellcasting for a casting class and granted spells without a caster", () => {
    const form = filled();
    form.spells = [{ ...blankSpellGrant([], "3"), spellAssetId: SPELL }];
    expect(checkSubclass(form, false).get("spells")).toEqual({ key: "needsCaster" });
    expect(checkSubclass(form, true).has("spells")).toBe(false);

    form.casting.castingType = "THIRD";
    form.casting.ability = "int";
    form.casting.unlockLevel = "3";
    form.casting.numerator = "1";
    form.casting.denominator = "3";
    form.casting.rounding = "DOWN";
    expect(checkSubclass(form, false).size).toBe(0);
    expect(checkSubclass(form, true).get("casting")).toEqual({ key: "classCasts" });

    form.casting.unlockLevel = "1";
    expect(checkSubclass(form, false).get("casting.unlockLevel")).toEqual({ key: "range", params: { min: 3, max: 20 } });
  });

  it("sends a third caster's spellcasting from its unlock level", () => {
    const form = filled();
    Object.assign(form.casting, { castingType: "THIRD", ability: "int", unlockLevel: "3", numerator: "1", denominator: "3", rounding: "DOWN", slotGrades: 4 });
    form.casting.levels = { 3: { cantrips: "2", known: "", prepared: "3", slots: ["2", "", "", "", "", "", "", "", ""], pactSlots: "", pactSlotLevel: "" } };
    const body = createSubclassBodyOf(form, CLASS_ID) as { spellcasting: { castingType: string; unlockLevel: number; levels: { level: number; spellSlots: number[] }[] } };

    expect(body.spellcasting).toMatchObject({ castingType: "THIRD", unlockLevel: 3, multiclassNumerator: 1, multiclassDenominator: 3 });
    expect(body.spellcasting.levels).toEqual([expect.objectContaining({ level: 3, spellSlots: [2], cantripsKnown: 2, preparedSpells: 3 })]);
  });
});
