import { choiceBindingProblems, grantsDueAt } from "#src/modules/classes/domain/ClassProgression";
import { ClassChoiceSchema, FeatureGrantSchema } from "#src/modules/classes/domain/dto/ClassDefinitionDto";

const FEATURE = "10000000-0000-4000-8000-000000000001";
const AXE = "10000000-0000-4000-8000-000000000002";
const SWORD = "10000000-0000-4000-8000-000000000003";

const choice = (options: { code: string; linkedAssetId: string | null }[], extra: Record<string, unknown> = {}) =>
  ClassChoiceSchema.parse({
    key: "weapon",
    choiceType: "WEAPON_MASTERY",
    minimumSelections: 1,
    maximumSelections: 1,
    displayOrder: 0,
    options: options.map((option) => ({ ...option, label: option.code })),
    ...extra,
  });

const grant = FeatureGrantSchema.parse({
  key: "mastery",
  featureAssetId: FEATURE,
  grantOperation: "GRANT",
  displayOrder: 0,
  bindings: [{ parameterKey: "weapon", bindingSource: "CLASS_CHOICE", choiceKey: "weapon" }],
});

describe("class choices bound to a feature's parameter", () => {
  it("hands the feature the content an option links, not the option's code", () => {
    const linked = choice([
      { code: "axe", linkedAssetId: AXE },
      { code: "sword", linkedAssetId: SWORD },
    ]);
    const due = grantsDueAt(
      { levels: [{ level: 1, featureGrants: [grant] }], progressionTracks: [], choices: [linked] },
      1,
      { choices: { weapon: ["sword"] }, featureChoices: [] },
      {},
    );

    expect(due[0]?.parameters).toEqual({ weapon: SWORD });
  });

  it("refuses choices that can never fill the parameter", () => {
    const linked = choice([{ code: "axe", linkedAssetId: AXE }]);
    const plain = choice([{ code: "fire", linkedAssetId: null }]);

    expect(choiceBindingProblems(linked, "ASSET_REF")).toEqual([]);
    expect(choiceBindingProblems(plain, "TEXT")).toEqual([]);
    expect(choiceBindingProblems(plain, "ASSET_REF")).toHaveLength(1);
    expect(choiceBindingProblems(linked, "TEXT")).toHaveLength(1);
    expect(choiceBindingProblems(choice([], { optionFilter: { assetTypes: ["ITEM"] } }), "ASSET_REF")).toEqual([]);
    expect(choiceBindingProblems(choice([{ code: "fire", linkedAssetId: null }, { code: "cold", linkedAssetId: null }], { maximumSelections: 2 }), "TEXT")).toHaveLength(1);
  });
});
