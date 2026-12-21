import { describe, expect, it } from "vitest";

import type { FullFeature } from "@/modules/features/api";
import { blankFeatureForm, checkFeature, featureChangesOf, formOf } from "@/modules/features/featureEditing";
import { blankEffect, blankResource, graphOf, keyRenamer, partsOf, renameVariable, vocabularyOf } from "@/modules/features/featureParts";

const c = (value: number) => ({ type: "CONST" as const, value });

/** A monk-like feature: a die table, ki points, an activation spending them and effects. */
const stored = {
  id: "f1",
  assetId: "a1",
  name: "Kampfkunst",
  summary: null,
  status: "ACTIVE",
  releasedToPlayers: false,
  rulesetPolicy: "RESTRICTED",
  rulesetIds: ["r"],
  featureType: "ACTIVE",
  stackingMode: "NONE",
  description: null,
  version: 3,
  assetVersion: 2,
  sections: [],
  parameters: [{ key: "bonus", valueType: "INTEGER", required: false, defaultValue: 2 }],
  choices: [],
  resources: [{ key: "ki", name: "Ki", maximumExpression: { type: "VAR", key: "level.class" }, recovery: "SHORT_REST" }],
  scalingTracks: [{ key: "die", valueType: "DIE", scaleBy: "CLASS_LEVEL", values: [{ minimumLevel: 1, value: { count: 1, faces: 6 } }, { minimumLevel: 5, value: { count: 1, faces: 8 } }] }],
  activations: [{ key: "flurry", activationType: "BONUS_ACTION", trigger: null, duration: null, concentration: false, costs: [{ costType: "RESOURCE", resourceKey: "ki", amountExpression: c(1) }] }],
  effects: [
    { key: "hit", activationKey: "flurry", condition: null, payload: { type: "DAMAGE", damageType: "BLUDGEONING", dice: { ref: "scale.die" }, amount: { type: "VAR", key: "ability.dex.modifier" } }, displayOrder: 0 },
    { key: "ac", activationKey: null, condition: null, payload: { type: "MODIFIER", stat: "ac", amount: { type: "ADD", args: [c(1), { type: "VAR", key: "param.bonus" }] } }, displayOrder: 1 },
    { key: "odd", activationKey: null, condition: { type: "ACTOR_LEVEL", operator: "GTE", value: 5 }, payload: { type: "INFORMATION", message: "x" }, displayOrder: 2 },
  ],
  supersedes: [],
} as unknown as FullFeature;

describe("feature editor form", () => {
  it("reads a stored feature and gives back the same graph", () => {
    const form = formOf(stored);
    expect(form.effects[1]!.amount).toBe("1 + param.bonus");
    expect(form.effects[0]!.dice).toBe("REF");
    expect(form.effects[2]!.kept).not.toBeNull();
    expect(form.tracks[0]!.steps.map((step) => step.value.faces)).toEqual(["6", "8"]);
    const graph = graphOf(form);
    expect(graph.effects).toEqual(stored.effects);
    expect(graph.resources).toEqual(stored.resources);
    expect(graph.scalingTracks).toEqual(stored.scalingTracks);
    expect(graph.activations).toEqual(stored.activations);
    expect(graph.parameters).toEqual(stored.parameters);
    expect(partsOf(graph).effects.length).toBe(3);
  });

  it("finds nothing to complain about in a stored feature, and sends nothing unchanged", () => {
    const form = formOf(stored);
    // Read twice it is the same form, so the editor doesn't count it as changed.
    expect(formOf(stored)).toEqual(form);
    expect([...checkFeature(form).keys()]).toEqual([]);
    expect(featureChangesOf(form, formOf(stored))).toEqual({});
  });

  it("sends all rule parts when one changes", () => {
    const form = formOf(stored);
    form.resources[0]!.recovery = "LONG_REST";
    const changes = featureChangesOf(form, formOf(stored));
    expect(Object.keys(changes).sort()).toEqual(["activations", "choices", "effects", "parameters", "resources", "scalingTracks", "supersedes"]);
    form.name = "Neu";
    expect(featureChangesOf(form, formOf(stored)).name).toBe("Neu");
  });

  it("mirrors the API's rules at the fields", () => {
    const form = formOf(stored);
    form.name = "";
    form.parameters[0]!.key = "Bad Key";
    form.effects[1]!.amount = "1 + level";
    form.effects.push(blankEffect("e2", "DAMAGE"));
    form.effects[3]!.diceCount = "1 +";
    form.resources.push({ ...blankResource(form.resources), name: "" });
    const issues = checkFeature(form);
    expect(issues.get("name")).toEqual({ key: "nameRequired" });
    expect(issues.get("parameters.0.key")).toEqual({ key: "keyFormat" });
    expect(issues.get("effects.1.amount")).toEqual({ key: "unknownVariable", params: { name: "level" } });
    expect(issues.get("effects.3.damageType")).toEqual({ key: "required" });
    expect(issues.get("effects.3.diceCount")).toEqual({ key: "formula" });
    expect(issues.get("resources.1.name")).toEqual({ key: "required" });
  });

  it("carries a renamed key into the formulas", () => {
    const form = formOf(stored);
    renameVariable(form, "param.bonus", "param.extra");
    renameVariable(form, "scale.die", "scale.martial");
    expect(form.effects[1]!.amount).toBe("1 + param.extra");
    expect(form.effects[0]!.diceRef).toBe("scale.martial");
  });

  it("carries a renamed key into effects kept as stored, and takes any typed key", () => {
    const form = formOf(stored);
    form.effects[0]!.kept = { condition: { type: "VAR", key: "param.bonus" }, amount: { type: "ADD", args: [{ type: "VAR", key: "param.bonusx" }] } } as never;
    renameVariable(form, "param.bonus", "param.extra");
    expect(form.effects[0]!.kept).toEqual({ condition: { type: "VAR", key: "param.extra" }, amount: { type: "ADD", args: [{ type: "VAR", key: "param.bonusx" }] } });

    // A key typed half-way with a special character neither throws nor matches other text.
    expect(() => renameVariable(form, "param.a(", "param.a(b")).not.toThrow();
    renameVariable(form, "param.extra", "param.$&");
    expect(form.effects[1]!.amount).toBe("1 + param.$&");
  });

  it("never carries formulas into a key another row has while a key is typed", () => {
    const rows = [{ key: "uses" }, { key: "uses2" }];
    const formulas = ["param.uses + 1", "param.uses2 * 2"];
    const rename = keyRenamer(
      () => rows,
      (from, to) => formulas.forEach((formula, index) => (formulas[index] = formula.replace(new RegExp(`param\\.${from}\\b`, "g"), `param.${to}`))),
    );

    // "uses2" → "uses" (taken) → "uses3": the other row's formula keeps its key.
    rename(rows[1]!, "uses");
    rename(rows[1]!, "uses3");
    expect(formulas).toEqual(["param.uses + 1", "param.uses3 * 2"]);
    rename(rows[1]!, "");
    rename(rows[1]!, "x");
    expect(formulas).toEqual(["param.uses + 1", "param.x * 2"]);
  });

  it("names the options of choices as values of formulas", () => {
    const form = blankFeatureForm();
    form.choices.push({ key: "pick", choiceType: "ABILITY", minimum: "1", maximum: "1", filterTypes: [], options: [{ code: "str", label: "Stärke", linkedAssetId: null, value: null }] });
    const vocabulary = vocabularyOf(form);
    expect(vocabulary.values.has("choice.pick.str")).toBe(true);
    expect(vocabulary.names.get("choice.pick.str")).toBe("Stärke");
  });

  it("starts empty before the feature has loaded", () => {
    expect(blankFeatureForm().effects).toEqual([]);
  });
});
