import { describe, expect, it } from "vitest";

import { effectGroups } from "@/modules/storylines/effects";
import { blankEffect, blankSectionForm, checkSection, signedOf, type StorylineEffect } from "@/modules/storylines/sectionEditing";

const ID = "00000000-0000-4000-8000-000000000001";
const keysOf = (issues: Map<string, { key: string }>) => Object.fromEntries([...issues].map(([path, issue]) => [path, issue.key]));

describe("scene effects", () => {
  it("reads signed numbers as typed", () => {
    expect(signedOf("+5")).toBe(5);
    expect(signedOf("−3")).toBe(-3);
    expect(signedOf(" ")).toBeNull();
    expect(signedOf("5a")).toBeNaN();
  });

  it("needs what each kind names, a change within ±100 and an outcome the scene has", () => {
    const form = { ...blankSectionForm(), name: "Am Tor", outcomes: [{ key: "bribe", label: "Bestechen" }] };
    form.effects = [
      { ...blankEffect([], "FLAG", "bribe"), key: "e1" },
      { ...blankEffect([], "REPUTATION"), key: "e2", subjectAssetId: ID, delta: "0" },
      { ...blankEffect([], "ITEM", "gone"), key: "e3", itemAssetId: ID, quantity: "1000" },
      { ...blankEffect([], "QUEST_STATE"), key: "e4", questAssetId: ID },
    ];
    expect(keysOf(checkSection(form, null, null))).toEqual({
      "effects.e1.flag": "required",
      "effects.e2.delta": "delta",
      "effects.e3.outcome": "EFFECT_OUTCOME_MISSING",
      "effects.e3.quantity": "range",
    });
  });

  it("groups effects by outcome in the scene's order, every outcome last", () => {
    const effect = (key: string, outcomeKey: string | null): StorylineEffect => ({ key, outcomeKey, note: null, type: "FLAG", flagId: ID, set: true });
    const groups = effectGroups(
      [effect("a", null), effect("b", "fight"), effect("c", "bribe")],
      [
        { key: "bribe", label: "Bestechen" },
        { key: "fight", label: "Kämpfen" },
        { key: "flee", label: "Fliehen" },
      ],
    );
    expect(groups.map((group) => [group.outcomeKey, group.effects.map((entry) => entry.key)])).toEqual([
      ["bribe", ["c"]],
      ["fight", ["b"]],
      [null, ["a"]],
    ]);
  });
});
