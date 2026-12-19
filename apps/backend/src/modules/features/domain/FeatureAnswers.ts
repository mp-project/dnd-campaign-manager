import { SKILLS } from "#core/rules/vocabulary";
import type { FeatureGraph } from "#src/modules/features/domain/dto/FeatureDefinitionDto";
import type { ResolvedFeatureGraph } from "#src/modules/features/domain/FeatureResolver";

/**
 * What the answers to a feature's choices give by themselves, without an effect naming them:
 * skills, languages and the content chosen (spells, items one is proficient with).
 */
export type FeatureAnswers = { skills: string[]; languages: string[]; spellAssetIds: string[]; itemAssetIds: string[] };

/** Option keys know no hyphens, the rules' codes no underscores (`animal_handling`). */
const ruleCode = (code: string) => code.replaceAll("_", "-");

/**
 * The answers of one applied feature. `assetTypeOf` names the type of chosen or linked content:
 * a spell is known whatever the choice is called, an item counts where a proficiency is chosen.
 */
export function featureAnswersOf(
  choices: FeatureGraph["choices"],
  resolved: Pick<ResolvedFeatureGraph, "choices">,
  assetTypeOf: (assetId: string) => string | undefined,
): FeatureAnswers {
  const given: FeatureAnswers = { skills: [], languages: [], spellAssetIds: [], itemAssetIds: [] };
  const typeOf = new Map(choices.map((choice) => [choice.key, choice.choiceType]));

  for (const { key, selections } of resolved.choices) {
    const choiceType = typeOf.get(key);

    for (const { code, assetId } of selections) {
      const assetType = assetId ? assetTypeOf(assetId) : undefined;

      if (assetId && assetType === "SPELL") given.spellAssetIds.push(assetId);
      else if (assetId && assetType === "ITEM" && choiceType === "PROFICIENCY") given.itemAssetIds.push(assetId);
      else if (code && choiceType === "LANGUAGE") given.languages.push(ruleCode(code));
      else if (code && choiceType === "PROFICIENCY" && (SKILLS as readonly string[]).includes(ruleCode(code))) given.skills.push(ruleCode(code));
    }
  }

  return given;
}
