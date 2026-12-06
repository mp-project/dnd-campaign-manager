import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import type { FeatDetail, PrerequisiteNode } from "./api";

/** Proficiency keys of prerequisites the app names (`feats.proficiencies.*`); others show as stored. */
const PROFICIENCIES = [
  "armor.light",
  "armor.medium",
  "armor.heavy",
  "armor.shield",
  "weapon.simple",
  "weapon.martial",
] as const;

/** Every asset a prerequisite tree names (classes, species, feats), for looking up their names. */
export function prerequisiteAssets(node: PrerequisiteNode | null): string[] {
  if (!node) return [];
  if (node.type === "ALL" || node.type === "ANY") return node.children.flatMap(prerequisiteAssets);
  if (node.type === "NOT") return prerequisiteAssets(node.child);
  if ((node.type === "CLASS" || node.type === "SPECIES" || node.type === "FEAT") && node.assetId) return [node.assetId];
  return [];
}

/** Texts of a feat's values shared by list and dialog (repeatability, prerequisites). */
export function useFeatFormat() {
  const { t } = useAppI18n();
  const { number } = useFormat();
  const rules = useRuleLabels();

  // i18n-dynamic: feats.repeatability.*
  const repeatability = (rule: Pick<FeatDetail["repeatability"], "mode" | "maximumOccurrences">) =>
    rule.mode === "LIMITED" && rule.maximumOccurrences
      ? t("feats.repeatability.LIMITED", { count: number(rule.maximumOccurrences) })
      : t(`feats.repeatability.${rule.mode}`);

  // i18n-dynamic: feats.proficiencies.*
  const proficiency = (key: string) =>
    (PROFICIENCIES as readonly string[]).includes(key) ? t(`feats.proficiencies.${key as (typeof PROFICIENCIES)[number]}`) : key;

  /**
   * One prerequisite as a sentence part; groups nested in groups get brackets. `nameOf` names a
   * referenced class, species or feat (null: one the viewer may not see).
   */
  function prerequisite(node: PrerequisiteNode, nameOf: (assetId: string) => string, nested = false): string {
    const name = (assetId: string | null) => (assetId ? nameOf(assetId) : t("common.reference.unknownInline"));
    switch (node.type) {
      case "ALL":
      case "ANY": {
        const parts = node.children.map((child) => prerequisite(child, nameOf, true));
        const text = parts.join(node.type === "ALL" ? t("feats.prerequisites.and") : t("feats.prerequisites.or"));
        return nested && parts.length > 1 ? `(${text})` : text;
      }
      case "NOT":
        return t("feats.prerequisites.not", { condition: prerequisite(node.child, nameOf, true) });
      case "ABILITY_MIN":
        return t("feats.prerequisites.ability", { ability: rules.ability(node.ability), minimum: number(node.minimum) });
      case "PROFICIENCY":
        return t("feats.prerequisites.proficiency", { proficiency: proficiency(node.proficiency) });
      case "CLASS":
        return node.minimumLevel
          ? t("feats.prerequisites.classLevel", { name: name(node.assetId), level: number(node.minimumLevel) })
          : t("feats.prerequisites.class", { name: name(node.assetId) });
      case "SPECIES":
        return t("feats.prerequisites.species", { name: name(node.assetId) });
      case "FEAT":
        return t("feats.prerequisites.feat", { name: name(node.assetId) });
      case "SPELLCASTING":
        return t("feats.prerequisites.spellcasting");
      case "LEVEL":
        return t("feats.prerequisites.level", { level: number(node.minimumCharacterLevel) });
      case "CUSTOM":
        return node.description;
    }
  }

  return { repeatability, prerequisite };
}
