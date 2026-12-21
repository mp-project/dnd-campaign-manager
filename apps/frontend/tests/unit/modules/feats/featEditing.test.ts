import { describe, expect, it } from "vitest";

import type { FullFeat } from "@/modules/feats/api";
import { blankChoice, blankForm, changesOf, checkFeat, type FeatForm } from "@/modules/feats/featEditing";
import { blankGrant } from "@/modules/features/grants";
import { blankRow, checkPrerequisites, type GroupForm, groupOf, prerequisitesOf } from "@/modules/feats/featPrerequisites";

type PrerequisiteNode = NonNullable<FullFeat["prerequisites"]>;

const FEAT = "00000000-0000-4000-8000-000000000001";
const ELF = "00000000-0000-4000-8000-000000000002";
const FEATURE = "00000000-0000-4000-8000-000000000003";

const issuesOf = (form: FeatForm, featAssetId: string | null = null) =>
  Object.fromEntries([...checkFeat(form, featAssetId)].map(([path, issue]) => [path, issue.key]));

describe("feat prerequisites", () => {
  it("read and write the stored tree unchanged, negations and nested groups included", () => {
    const tree = {
      type: "ALL",
      children: [
        { type: "SPELLCASTING" },
        {
          type: "ANY",
          children: [
            { type: "ABILITY_MIN", ability: "int", minimum: 13 },
            { type: "NOT", child: { type: "SPECIES", assetId: ELF } },
          ],
        },
        { type: "CLASS", assetId: FEAT, minimumLevel: 3 },
      ],
    } as PrerequisiteNode;

    expect(prerequisitesOf(groupOf(tree))).toEqual(tree);
    // A single condition is sent without a group around it; none at all is null.
    const single = { type: "NOT", child: { type: "LEVEL", minimumCharacterLevel: 4 } } as PrerequisiteNode;
    expect(prerequisitesOf(groupOf(single))).toEqual(single);
    expect(prerequisitesOf(groupOf(null))).toBeNull();
  });

  it("checks the values each condition needs", () => {
    const form = { ...blankForm(), name: "Test" };
    const group = { ...blankRow("p", [], "GROUP"), id: "p.3" };
    form.prerequisites.rows = [
      { ...blankRow("p", [], "ABILITY_MIN"), minimum: "40" },
      { ...blankRow("p", [], "FEAT"), id: "p.1", assetId: FEAT },
      { ...blankRow("p", [], "CUSTOM"), id: "p.2", customKey: "Orden", description: "" },
      group,
    ];

    expect(issuesOf(form, FEAT)).toEqual({
      "prerequisites.0.minimum": "range",
      "prerequisites.1.assetId": "selfPrerequisite",
      "prerequisites.2.customKey": "key",
      "prerequisites.2.description": "required",
      "prerequisites.3.group": "groupEmpty",
    });
  });
});

describe("feat editing", () => {
  it("checks repeatability, choices and grants as the API does", () => {
    const form = { ...blankForm(), name: "Elementaradept", repeatabilityMode: "DISTINCT_BY_CHOICE" as const };
    const element = { ...blankChoice([]), label: "Element", minimumSelections: "0", choiceType: "DAMAGE_TYPE" as const };
    const other = { ...blankChoice([element]), label: "", minimumSelections: "3", maximumSelections: "2", dependsOnChoiceKey: element.key };
    element.dependsOnChoiceKey = other.key;
    form.choices = [element, other];
    form.repeatabilityChoiceKey = element.key;
    const grant = { ...blankGrant([]), featureAssetId: FEATURE };
    grant.bindings = [{ parameterKey: "type", source: "CHOICE", kind: "TEXT", text: "", flag: false, raw: null, contextKey: "", choiceKey: "gone", trackKey: "" }];
    form.featureGrants = [grant];

    expect(issuesOf(form)).toEqual({
      repeatabilityChoiceKey: "repeatChoiceOptional",
      "choices.0.dependsOnChoiceKey": "cycle",
      "choices.0.options": "optionsNeeded",
      "choices.1.label": "required",
      "choices.1.minimumSelections": "minAboveMax",
      "choices.1.dependsOnChoiceKey": "cycle",
      "choices.1.options": "optionsNeeded",
      "featureGrants.0.bindings.0": "choiceGone",
    });
  });

  it("offers catalog choices without options and empties what no longer applies", () => {
    const base = { ...blankForm(), name: "Magieeingeweihter" };
    const spells = { ...blankChoice([]), label: "Zaubertricks", choiceType: "SPELL" as const, fromCatalog: true, maximumSelections: "2", minimumSelections: "2" };
    spells.options = [{ code: "option_1", label: "Stale", linkedAssetId: FEATURE, forAnswers: [] }];
    const form: FeatForm = { ...base, choices: [spells], maximumOccurrences: "5" };

    expect(issuesOf(form)).toEqual({});
    const changes = changesOf(form, base);
    expect(changes.choices).toEqual([
      expect.objectContaining({ key: spells.key, optionFilter: { assetTypes: ["SPELL"], criteria: {} }, options: [] }),
    ]);
    // The limit of a feat taken once isn't sent; the definition parts go together.
    expect(changes.repeatability).toEqual({ mode: "ONCE", maximumOccurrences: null, repeatabilityChoiceKey: null });
    expect(changes).toHaveProperty("prerequisites", null);
    expect(changes).not.toHaveProperty("name", undefined);
  });
});

describe("prerequisite limits", () => {
  const leaf = (id: string) => blankRow(id, []);
  const group = (id: string, rows: ReturnType<typeof blankRow>[], negated = false) => ({ ...blankRow(id, [], "GROUP"), negated, group: { mode: "ANY" as const, rows } });

  it("counts negations as levels, as the API does", () => {
    // ALL 1 › NOT 2 › ANY 3 › NOT 4 › ANY 5 › NOT 6 › leaf 7
    const deep: GroupForm = { mode: "ALL", rows: [leaf("a"), group("g", [group("h", [{ ...leaf("x"), negated: true }], true)], true)] };
    expect(checkPrerequisites(deep, null).get("prerequisites")).toEqual({ key: "tooDeep" });
  });

  it("counts the group around several rows", () => {
    const fifty: GroupForm = { mode: "ALL", rows: Array.from({ length: 50 }, (_, index) => leaf(`r${index}`)) };
    expect(checkPrerequisites(fifty, null).get("prerequisites")).toEqual({ key: "rowsMax", params: { max: 50 } });
    expect(checkPrerequisites({ mode: "ALL", rows: fifty.rows.slice(0, 49) }, null).get("prerequisites")).toBeUndefined();
  });

  it("sends what an ability choice raises, and nothing when it only names the ability", () => {
    const base = { ...blankForm(), name: "Attribute" };
    const row = {
      ...blankChoice([]),
      label: "Attribut",
      choiceType: "ABILITY_SCORE" as const,
      raises: true,
      maximumSelections: "2",
      options: ["str", "dex"].map((code) => ({ code, label: code, linkedAssetId: null, forAnswers: [] })),
    };
    const sent = (change: Partial<typeof row>) => changesOf({ ...base, choices: [{ ...row, ...change }] }, base).choices?.[0]?.abilityIncrease;

    expect(issuesOf({ ...base, choices: [row] })).toEqual({ "choices.0.increaseTotal": "increaseTooSmall" });
    expect(sent({ increaseTotal: "2" })).toEqual({ total: 2, maximumScore: 20 });
    expect(sent({ raises: false })).toBeNull();
  });

  it("ties options to answers of the choice before, and drops answers that are gone", () => {
    const base = { ...blankForm(), name: "Eingeweihter" };
    const list = { ...blankChoice([]), label: "Liste", options: [{ code: "wizard", label: "Magier", linkedAssetId: null, forAnswers: [] }] };
    const spells = {
      ...blankChoice([list]),
      label: "Zauber",
      dependsOnChoiceKey: list.key,
      options: [{ code: "light", label: "Licht", linkedAssetId: null, forAnswers: ["wizard", "cleric"] }],
    };
    const sent = (rows: FeatForm["choices"]) => changesOf({ ...base, choices: rows }, base).choices?.at(-1)?.options[0]?.forAnswers;

    expect(sent([list, spells])).toEqual(["wizard"]);
    expect(sent([list, { ...spells, dependsOnChoiceKey: "" }])).toEqual([]);
  });
});
