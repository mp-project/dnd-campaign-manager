import { describe, expect, it } from "vitest";

import { blankEffect } from "@/modules/spells/spellParts";
import { blankForm, blankMaterial, blankTarget, changesOf, checkSpell, createBodyOf, type SpellForm } from "@/modules/spells/spellEditing";

const issuesOf = (form: SpellForm) => Object.fromEntries([...checkSpell(form)].map(([path, issue]) => [path, issue.key]));

describe("spell editing", () => {
  it("checks the API's rules at the fields", () => {
    const form = blankForm();
    form.castingTimeType = "REACTION";
    form.rangeType = "DISTANCE";
    form.durationType = "TIMED";
    form.componentMaterial = true;
    // Special requirements may be several, a focus only once.
    form.requirements = [{ type: "SPECIAL", details: "" }, { type: "SPECIAL", details: "x" }, { type: "FOCUS", details: "" }, { type: "FOCUS", details: "" }];
    form.targets = [{ ...blankTarget([]), targetType: "AREA", size: "" , minimumCount: "3", maximumCount: "2" }];

    form.effects = [{ ...blankEffect("effect_1", "INFORMATION"), targetKey: "gone", message: "x" }];

    expect(issuesOf(form)).toEqual({
      name: "nameRequired",
      castingTrigger: "required",
      rangeDistance: "required",
      durationAmount: "required",
      componentMaterial: "materialNeeded",
      "requirements.0.details": "required",
      "requirements.3.type": "duplicate",
      "targets.0.minimumCount": "minAboveMax",
      "targets.0.size": "required",
      "effects.0.targetKey": "targetMissing",
    });
  });

  it("asks for a text unless the spell has a section or an effect", () => {
    const form = { ...blankForm(), name: "Funke", rangeDistance: "30" };

    expect(issuesOf(form)).toEqual({ description: "textNeeded" });
    expect(issuesOf({ ...form, effects: [{ ...blankEffect("effect_1", "INFORMATION"), message: "Funkt." }] })).toEqual({});
  });

  it("empties what no longer applies and sends only changes", () => {
    const base: SpellForm = {
      ...blankForm(),
      name: "Feuerball",
      level: "3",
      rangeDistance: "150",
      castingTrigger: "alt",
      componentMaterial: true,
      materials: [{ ...blankMaterial(), description: "Schwefel", costAmount: "50", replaceableByFocus: true, consumed: true }],
      description: "Bumm",
    };
    expect(createBodyOf(base)).toMatchObject({
      rangeDistance: 150,
      rangeUnit: "FEET",
      materials: [{ description: "Schwefel", costAmount: 50, currency: "GP", consumed: true, replaceableByFocus: false }],
    });
    expect(createBodyOf(base)).not.toHaveProperty("castingTrigger");

    const changed: SpellForm = { ...base, rangeType: "SELF", componentMaterial: false, level: "0", isRitual: true };
    expect(changesOf(changed, base)).toEqual({ level: 0, rangeType: "SELF", rangeDistance: null, rangeUnit: null, componentMaterial: false, materials: [] });
  });
});
