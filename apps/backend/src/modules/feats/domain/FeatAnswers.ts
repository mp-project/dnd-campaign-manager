import { ABILITIES, type Ability, SKILLS } from "#core/rules/vocabulary";
import { UUID_PATTERN } from "#core/uuid";
import type { FeatChoice, FeatDefinition } from "#src/modules/feats/domain/dto/FeatDefinitionDto";

/** An ability a feat raises; `maximumScore` is the score it can't raise it above. */
export type FeatAbilityIncrease = { ability: Ability; amount: number; maximumScore: number };

type FeatProficiency = {
  proficiencyType: "ARMOR" | "WEAPON" | "TOOL" | "SKILL" | "SAVING_THROW" | "LANGUAGE";
  code: string | null;
  assetId: string | null;
};

type FeatAnswers = {
  abilityIncreases: FeatAbilityIncrease[];
  proficiencies: FeatProficiency[];
  spellAssetIds: string[];
};

const PROFICIENCY_TYPES: Partial<Record<FeatChoice["choiceType"], FeatProficiency["proficiencyType"]>> = {
  SAVING_THROW: "SAVING_THROW",
  SKILL_PROFICIENCY: "SKILL",
  TOOL_PROFICIENCY: "TOOL",
  WEAPON_PROFICIENCY: "WEAPON",
  ARMOR_PROFICIENCY: "ARMOR",
  LANGUAGE: "LANGUAGE",
};

/** Option keys know no hyphens, the rules' codes no underscores (`animal_handling`). */
const ruleCode = (code: string) => code.replaceAll("_", "-");

function increasesOf(choice: FeatChoice, values: readonly string[]): FeatAbilityIncrease[] {
  const rule = choice.abilityIncrease;
  const abilities = ABILITIES.filter((ability) => values.includes(ability));

  if (choice.choiceType !== "ABILITY_SCORE" || !rule) return [];

  return abilities.map((ability, index) => ({
    ability,
    amount: Math.floor(rule.total / abilities.length) + (index < rule.total % abilities.length ? 1 : 0),
    maximumScore: rule.maximumScore,
  }));
}

/**
 * What the answers to a feat's choices give a character by themselves, without a granted feature:
 * raised abilities, proficiencies and spells. A skill named among tools ("skills or tools of your
 * choice") is a skill.
 */
export function featAnswersOf(definition: FeatDefinition, answers: Readonly<Record<string, readonly string[]>>): FeatAnswers {
  const given: FeatAnswers = { abilityIncreases: [], proficiencies: [], spellAssetIds: [] };

  for (const choice of definition.choices) {
    const values = answers[choice.key] ?? [];
    const proficiencyType = PROFICIENCY_TYPES[choice.choiceType];

    given.abilityIncreases.push(...increasesOf(choice, values));

    for (const value of values) {
      const option = choice.options.find((entry) => entry.code === value);
      const assetId = option ? option.linkedAssetId : UUID_PATTERN.test(value) ? value : null;

      if (choice.choiceType === "SPELL") {
        if (assetId) given.spellAssetIds.push(assetId);
      } else if (proficiencyType) {
        const code = assetId ? null : ruleCode(value);
        const isSkill = code !== null && (SKILLS as readonly string[]).includes(code);

        given.proficiencies.push({ proficiencyType: isSkill ? "SKILL" : proficiencyType, code, assetId });
      }
    }
  }

  return given;
}
