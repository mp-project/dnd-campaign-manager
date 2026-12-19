import type { MaybeRefOrGetter } from "vue";

import { useReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import type { CharacterChoice } from "./api";

type Option = CharacterChoice["options"][number];

/** How the wizard and the sheet word a choice: its title, where it comes from, its options. */
export function useChoiceText(campaignId: MaybeRefOrGetter<string | null>, assetIds: MaybeRefOrGetter<readonly string[]>) {
  const { t } = useAppI18n();
  const rules = useRuleLabels();
  const references = useReferences(campaignId, assetIds);

  function title(choice: CharacterChoice): string {
    switch (choice.kind) {
      case "PROFICIENCY":
        // i18n-dynamic: characters.choices.proficiency.*
        return choice.choiceType ? t(`characters.choices.proficiency.${choice.choiceType}` as never) : t("characters.choices.kinds.PROFICIENCY");
      case "OPTIONS":
        if (choice.label) return choice.label;
        // i18n-dynamic: characters.choices.optionTypes.*
        if (choice.choiceType && (choice.source === "CLASS" || choice.source === "SUBCLASS")) return t(`characters.choices.optionTypes.${choice.choiceType}` as never);
        break;
      case "VARIANTS":
      case "FEATURE":
        if (choice.label) return choice.label;
        break;
    }
    // i18n-dynamic: characters.choices.kinds.*
    return t(`characters.choices.kinds.${choice.kind}` as never);
  }

  /** "Elf · ab Stufe 3" */
  function context(choice: CharacterChoice, sourceName: string | null): string {
    // i18n-dynamic: characters.choices.sources.*
    const parts = [sourceName ?? t(`characters.choices.sources.${choice.source}` as never)];
    if (choice.level !== null) parts.push(t("characters.choices.level", { level: choice.level }));
    return parts.join(" · ");
  }

  function optionLabel(choice: CharacterChoice, option: Option): string {
    if (option.label) return option.label;
    if (option.assetId) {
      const state = references.get(option.assetId);
      return state?.available ? state.name : "…";
    }
    if (choice.kind === "SIZE") return rules.size(option.value);
    if (choice.kind === "ABILITY_INCREASE" || choice.choiceType === "ABILITY" || choice.choiceType === "SAVING_THROW") return rules.ability(option.value);
    if (choice.choiceType === "ARMOR") return rules.armor(option.value);
    if (choice.choiceType === "WEAPON") return rules.weapon(option.value);
    if (choice.choiceType === "SKILL") return rules.skill(option.value);
    if (choice.choiceType === "LANGUAGE") return rules.language(option.value);
    return option.value;
  }

  function count(choice: CharacterChoice): string {
    return choice.minimum === choice.maximum
      ? t("characters.choices.pickExactly", choice.maximum, { count: choice.maximum })
      : t("characters.choices.pickBetween", { min: choice.minimum, max: choice.maximum });
  }

  return { title, context, optionLabel, count };
}
