import { describe, expect, it } from "vitest";

import { blankForm, blankMaterial, blankTarget, changesOf, checkSpell, createBodyOf, type SpellForm } from "@/modules/spells/spellEditing";

const issuesOf = (form: SpellForm, effects: { targetKey: string | null }[] = []) =>
  Object.fromEntries([...checkSpell(form, effects)].map(([path, issue]) => [path, issue.key]));

describe("spell editing", () => {
  it("checks the API's rules at the fields", () => {
    const form = blankForm();
    form.castingTimeType = "REACTION";
    form.rangeType = "DISTANCE";
    form.durationType = "TIMED";
    form.componentMaterial = true;
    form.requirements = [{ type: "SPECIAL", details: "" }, { type: "SPECIAL", details: "x" }];
    form.targets = [{ ...blankTarget([]), targetType: "AREA", size: "" , minimumCount: "3", maximumCount: "2" }];

    expect(issuesOf(form, [{ targetKey: "gone" }])).toEqual({
      name: "nameRequired",
      castingTrigger: "required",
      rangeDistance: "required",
      durationAmount: "required",
      componentMaterial: "materialNeeded",
      "requirements.0.details": "required",
      "requirements.1.type": "duplicate",
      "targets.0.minimumCount": "minAboveMax",
      "targets.0.size": "required",
      targets: "targetInUse",
    });
  });

  it("asks for a text unless the spell has a section or a stored effect", () => {
    const form = { ...blankForm(), name: "Funke", rangeDistance: "30" };

    expect(issuesOf(form)).toEqual({ description: "textNeeded" });
    expect(issuesOf(form, [{ targetKey: null }])).toEqual({});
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
