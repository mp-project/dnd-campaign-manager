import { describe, expect, it } from "vitest";

import type { CharacterChoice } from "@/modules/characters/api";
import {
  allocate,
  answerChoice,
  answersOf,
  assignScore,
  blankBuild,
  buildShape,
  newClass,
  pruneAnswers,
  rollAbility,
  scoresFromPool,
  STANDARD_ARRAY,
  withClass,
  withFeat,
  withSpecies,
} from "@/modules/characters/build";

const SPECIES = "00000000-0000-4000-8000-000000000001";
const CLASS = "00000000-0000-4000-8000-000000000002";

function choice(part: Partial<CharacterChoice> & Pick<CharacterChoice, "kind" | "path">): CharacterChoice {
  const featureChoice = part.featureChoice ?? null;
  return {
    source: "CLASS",
    sourceAssetId: CLASS,
    label: null,
    choiceType: null,
    level: null,
    minimum: 1,
    maximum: 1,
    options: [],
    assetTypes: [],
    featCategories: [],
    allocation: null,
    selected: [],
    resets: [],
    open: true,
    ...part,
    featureChoice,
    id: [...part.path, ...(featureChoice ? [featureChoice.grantKey, featureChoice.choiceKey] : [])].join("."),
  };
}

const withFighter = () => {
  const build = withSpecies(blankBuild(), SPECIES);
  return { ...build, classes: [newClass(build, CLASS, 3)] };
};

describe("character build", () => {
  it("writes answers where the server says they go", () => {
    const build = withFighter();
    const skills = choice({ kind: "PROFICIENCY", path: ["classes", 0, "proficiencyChoices", "skills"], maximum: 2 });
    const answered = answerChoice(build, skills, ["athletics", "perception"]);

    expect(answered.classes[0]!.proficiencyChoices).toEqual({ skills: ["athletics", "perception"] });
    expect(build.classes[0]!.proficiencyChoices).toEqual({});
    expect(answerChoice(answered, skills, []).classes[0]!.proficiencyChoices).toEqual({});
  });

  it("replaces only its own group's variants and its own feature row", () => {
    let build = withFighter();
    build = { ...build, species: { ...build.species!, variantAssetIds: ["a", "x"] } };
    const group = choice({ kind: "VARIANTS", path: ["species", "variantAssetIds"], options: [{ value: "a", label: null, assetId: "a" }, { value: "b", label: null, assetId: "b" }] });
    expect(answerChoice(build, group, ["b"]).species!.variantAssetIds).toEqual(["x", "b"]);

    const feature = choice({ kind: "FEATURE", path: ["classes", 0, "featureChoices"], featureChoice: { grantKey: "style", choiceKey: "pick" } });
    const first = answerChoice(build, feature, ["defense"]);
    const second = answerChoice(first, feature, ["dueling"]);
    expect(second.classes[0]!.featureChoices).toEqual([{ grantKey: "style", choiceKey: "pick", values: ["dueling"] }]);
  });

  it("starts a new subclass's answers anew and keeps answers on a level change", () => {
    let build = withFighter();
    build = { ...build, classes: [{ ...build.classes[0]!, subclassChoices: { old: ["x"] } }] };
    const subclass = choice({ kind: "SUBCLASS", path: ["classes", 0, "subclassAssetId"] });
    const chosen = answerChoice(build, subclass, ["sub"]);
    expect(chosen.classes[0]).toMatchObject({ subclassAssetId: "sub", subclassChoices: {} });
    expect(withClass(chosen, 0, { level: 5 }).classes[0]).toMatchObject({ subclassAssetId: "sub", level: 5 });
    expect(withClass(chosen, 0, { classAssetId: "other" }).classes[0]).toMatchObject({ subclassAssetId: null, level: 3, key: "class_1" });
  });

  it("never creates a row for a choice of an older preview whose class is gone", () => {
    const build = withFighter();
    const gone = choice({ kind: "PROFICIENCY", path: ["classes", 1, "choices", "skills"] });
    expect(answerChoice(build, gone, ["athletics"])).toBe(build);
    expect(answerChoice(blankBuild(), choice({ kind: "SIZE", path: ["species", "size"] }), ["SMALL"]).species).toBeNull();
  });

  it("drops the answers to the background's former feat when another feat is chosen", () => {
    const BACKGROUND = "00000000-0000-4000-8000-000000000003";
    const build = {
      ...withFighter(),
      background: {
        backgroundAssetId: BACKGROUND,
        abilityAllocations: {},
        proficiencyChoices: {},
        featChoices: { origin: "feat-a" },
        featFeatChoices: { origin: { ability: ["str"] } },
        featureChoices: [],
      },
    };
    const feat = choice({ kind: "FEAT", path: ["background", "featChoices", "origin"] });
    expect(answerChoice(build, feat, ["feat-a"]).background!.featFeatChoices).toEqual({ origin: { ability: ["str"] } });
    const other = answerChoice(build, feat, ["feat-b"]).background!;
    expect(other.featChoices).toEqual({ origin: "feat-b" });
    expect(other.featFeatChoices).toEqual({});
  });

  it("reads answers from the build as edited, so quick answers build on each other", () => {
    const build = withFighter();
    const skills = choice({ kind: "PROFICIENCY", path: ["classes", 0, "proficiencyChoices", "skills"], maximum: 2 });
    const first = answerChoice(build, skills, [...answersOf(build, skills), "athletics"]);
    const second = answerChoice(first, skills, [...answersOf(first, skills), "perception"]);
    expect(answersOf(second, skills)).toEqual(["athletics", "perception"]);
    expect(answersOf(build, choice({ kind: "SUBCLASS", path: ["classes", 0, "subclassAssetId"] }))).toEqual([]);
  });

  it("drops answers no choice asks any more", () => {
    let build = withFighter();
    build = {
      ...build,
      classes: [{ ...build.classes[0]!, choices: { early: ["a"], late: ["b"] }, featureChoices: [{ grantKey: "g", choiceKey: "c", values: ["v"] }] }],
    };
    const pruned = pruneAnswers(build, [choice({ kind: "OPTIONS", path: ["classes", 0, "choices", "early"] })]);
    expect(pruned.classes[0]!.choices).toEqual({ early: ["a"] });
    expect(pruned.classes[0]!.featureChoices).toEqual([]);
  });

  it("empties the choices whose options depend on a changed answer", () => {
    const build = withFeat(blankBuild(), 0, "feat-a");
    build.feats[0]!.choices = { list: ["wizard"], spell: ["shield"], ability: ["int"] };
    const list = choice({ kind: "OPTIONS", path: ["feats", 0, "choices", "list"], resets: ["spell"] });

    expect(answerChoice(build, list, ["cleric"]).feats[0]!.choices).toEqual({ list: ["cleric"], ability: ["int"] });
  });

  it("adds, exchanges and removes feats, another feat starting its answers anew", () => {
    const one = withFeat(blankBuild(), 0, "feat-a");
    one.feats[0]!.choices = { ability: ["str"] };
    const two = withFeat(one, 1, "feat-a");
    expect(two.feats.map((row) => row.key)).toEqual(["feat_1", "feat_2"]);
    expect(withFeat(two, 0, "feat-a")).toBe(two);
    expect(withFeat(two, 0, "feat-b").feats[0]).toMatchObject({ featAssetId: "feat-b", choices: {} });
    expect(buildShape(withFeat(two, 0, "feat-b"))).not.toBe(buildShape(two));
    const left = withFeat(two, 0, null);
    expect(left.feats.map((row) => row.key)).toEqual(["feat_2"]);
    expect(withFeat(left, 1, "feat-c").feats.map((row) => row.key)).toEqual(["feat_2", "feat_3"]);
  });

  it("allocates increases without zeros", () => {
    const build = { ...blankBuild(), background: { backgroundAssetId: "bg", abilityAllocations: {}, proficiencyChoices: {}, featChoices: {}, featFeatChoices: {}, featureChoices: [] } };
    const increase = choice({ kind: "ABILITY_INCREASE", path: ["background", "abilityAllocations"] });
    expect(allocate(build, increase, { int: 2, wis: 0, cha: 1 }).background!.abilityAllocations).toEqual({ int: 2, cha: 1 });
  });

  it("keeps every value of the array in use once when assigning", () => {
    const scores = scoresFromPool(STANDARD_ARRAY);
    expect(scores).toEqual({ str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 });
    expect(assignScore(scores, STANDARD_ARRAY, "cha", 15)).toMatchObject({ str: 8, cha: 15 });
  });

  it("rolls four dice and drops the lowest", () => {
    const dice = [0, 0.99, 0.5, 0.2];
    let index = 0;
    expect(rollAbility(() => dice[index++]!)).toBe(6 + 4 + 2);
  });
});
