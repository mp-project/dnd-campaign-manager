import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";

/**
 * Names of the variables a feature's formulas use: the character's values in words, the feature's
 * own parameters, tables and resources by their key (`Parameter „dice“`), answers by the option's
 * label (`optionNames`).
 */
export function useVariableLabels(optionNames: () => ReadonlyMap<string, string> | undefined = () => undefined) {
  const { t } = useAppI18n();
  const rules = useRuleLabels();
  return (key: string): string => {
    if (key === "level.character") return t("features.grants.contexts.level");
    if (key === "level.class") return t("features.grants.contexts.classLevel");
    if (key === "level.source") return t("features.grants.contexts.sourceLevel");
    if (key === "proficiencyBonus") return t("features.grants.contexts.proficiencyBonus");
    const [group, name, modifier] = key.split(".");
    if (group === "ability" && name) {
      const ability = rules.ability(name);
      return modifier ? t("features.grants.contexts.abilityModifier", { ability }) : t("features.grants.contexts.ability", { ability });
    }
    if (group === "param" && name) return t("features.editor.variables.param", { key: name });
    if (group === "scale" && name) return t("features.editor.variables.scale", { key: name });
    if (group === "resource" && name) return t("features.editor.variables.resource", { key: name });
    if (group === "choice") return t("features.editor.variables.choice", { key: optionNames()?.get(key) ?? key });
    return key;
  };
}
