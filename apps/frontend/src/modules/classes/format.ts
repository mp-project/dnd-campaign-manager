import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useDistance } from "@/modules/campaign-settings/distance";
import { ITEM_CATEGORIES, TOOL_CATEGORIES } from "@/modules/items/model";

import type { ClassDetail } from "./api";
import { CASTING_TYPES, hitDieFaces } from "./model";

type ProficiencyRule = ClassDetail["proficiencies"][number];
type EquipmentOption = ClassDetail["startingEquipment"][number];
type Track = ClassDetail["progressionTracks"][number];
type NameOf = (id: string | null) => string;

type NamedAssets = {
  levels: readonly { featureGrants: readonly { featureAssetId: string; targetFeatureAssetId: string | null }[] }[];
  proficiencies: readonly { options: readonly { assetId: string | null }[] }[];
  startingEquipment: readonly { entries: readonly { itemAssetId: string | null }[] }[];
  choices: readonly { options: readonly { linkedAssetId: string | null }[] }[];
  spellcasting: { spellListAssetId: string | null } | null;
};

/** Every asset a class names (granted features, tools, items, the spell list, choice options), to look up their names. */
export function classAssets(item: NamedAssets): string[] {
  return [
    ...item.levels.flatMap((level) =>
      level.featureGrants.flatMap((grant) => [grant.featureAssetId, ...(grant.targetFeatureAssetId ? [grant.targetFeatureAssetId] : [])]),
    ),
    ...item.proficiencies.flatMap((rule) => rule.options.flatMap((option) => (option.assetId ? [option.assetId] : []))),
    ...item.startingEquipment.flatMap((option) => option.entries.flatMap((entry) => (entry.itemAssetId ? [entry.itemAssetId] : []))),
    ...item.choices.flatMap((choice) => choice.options.flatMap((option) => (option.linkedAssetId ? [option.linkedAssetId] : []))),
    ...(item.spellcasting?.spellListAssetId ? [item.spellcasting.spellListAssetId] : []),
  ];
}

/** Texts of a class's values shared by list and dialog (and later the character sheet). */
export function useClassFormat() {
  const { t } = useAppI18n();
  const { number, list } = useFormat();
  const rules = useRuleLabels();
  const distance = useDistance();
  const ordered = <T extends { displayOrder: number }>(items: readonly T[]) => [...items].sort((a, b) => a.displayOrder - b.displayOrder);

  /** One option of a proficiency rule: a code by its type, or an asset (a tool, a weapon) by its name. */
  const proficiencyOption = (rule: Pick<ProficiencyRule, "proficiencyType">, option: ProficiencyRule["options"][number], nameOf: NameOf) => {
    if (option.assetId) return nameOf(option.assetId);
    const code = option.code ?? "";
    switch (rule.proficiencyType) {
      case "ARMOR":
        return rules.armor(code);
      case "WEAPON":
        return rules.weapon(code);
      case "SKILL":
        return rules.skill(code);
      case "SAVING_THROW":
        return rules.ability(code);
      default:
        return code;
    }
  };

  // i18n-dynamic: items.categories.*, items.toolCategories.*
  /** An item or tool category of an equipment choice by its name; other codes as stored. */
  const category = (code: string) =>
    (ITEM_CATEGORIES as readonly string[]).includes(code)
      ? t(`items.categories.${code as (typeof ITEM_CATEGORIES)[number]}`)
      : (TOOL_CATEGORIES as readonly string[]).includes(code)
        ? t(`items.toolCategories.${code as (typeof TOOL_CATEGORIES)[number]}`)
        : code;

  return {
    ordered,
    /** The hit die (`W10`, `d10`). */
    hitDie: (hitDie: string) => rules.dice("", hitDieFaces(hitDie)),
    /** Primary abilities: "Stärke und Charisma", or "Stärke oder Geschicklichkeit" when one is enough. */
    primaryAbilities: (primary: { combinationMode: string; abilities: readonly string[] }) =>
      list(
        primary.abilities.map((ability) => rules.ability(ability)),
        primary.combinationMode === "ANY" ? "disjunction" : "conjunction",
      ),
    /** Saving throws by ability code. */
    savingThrows: (codes: readonly string[]) => list(codes.map((code) => rules.ability(code))),
    // i18n-dynamic: classes.casting.*, classes.castingShort.*
    casting: (type: string, short = false) =>
      ([...CASTING_TYPES, "THIRD"] as readonly string[]).includes(type)
        ? t(`classes.${short ? "castingShort" : "casting"}.${type as (typeof CASTING_TYPES)[number] | "THIRD"}`)
        : type,
    /** A proficiency rule: what the character gets ("Leichte Rüstung, Schilde"), or how many of what to choose. */
    proficiency: (rule: ProficiencyRule, nameOf: NameOf): string => {
      const names = rule.options.map((option) => proficiencyOption(rule, option, nameOf));
      if (rule.selectionMode === "FIXED") return list(names);
      const count = number(rule.choiceCount ?? 1);
      return names.length ? t("classes.proficiency.choose", { count, options: list(names, "disjunction") }) : t("classes.proficiency.chooseAny", { count });
    },
    /** A starting equipment option as one line: its entries (alternatives of a group with "oder") and its money. */
    equipment: (option: EquipmentOption, nameOf: NameOf): string => {
      const entryText = (entry: EquipmentOption["entries"][number]) => {
        if (entry.entryType === "FIXED_ITEM") return t("classes.equipment.item", { count: number(entry.quantity), name: nameOf(entry.itemAssetId) });
        const count = entry.choiceCount ?? entry.quantity;
        const choice =
          entry.entryType === "TOOL_CHOICE"
            ? t("classes.equipment.toolChoice", count, { count: number(count) })
            : t("classes.equipment.itemChoice", count, { count: number(count) });
        const categories = entry.typedFilter?.categories ?? [];
        return categories.length ? t("classes.equipment.of", { choice, categories: list(categories.map(category), "disjunction") }) : choice;
      };
      // Entries sharing a group are alternatives of each other, shown where the group starts.
      const parts: string[][] = [];
      const groups = new Map<string, string[]>();
      for (const entry of option.entries) {
        const group = entry.choiceGroup ? groups.get(entry.choiceGroup) : undefined;
        if (group) {
          group.push(entryText(entry));
          continue;
        }
        const part = [entryText(entry)];
        if (entry.choiceGroup) groups.set(entry.choiceGroup, part);
        parts.push(part);
      }
      const lines = parts.map((part) => list(part, "disjunction"));
      if (option.currencyAmount && option.currencyCode) lines.push(`${number(option.currencyAmount)} ${rules.currency(option.currencyCode)}`);
      return list(lines);
    },
    /** A value of a column of the class table, by the column's type. */
    trackValue: (track: Pick<Track, "valueType" | "unit">, value: unknown): string => {
      if (value === null || value === undefined) return "–";
      let text: string;
      if (track.valueType === "DIE" && typeof value === "object" && value && "faces" in value) {
        const die = value as { count: number; faces: number };
        text = rules.dice(die.count, die.faces);
      } else if (track.valueType === "DISTANCE" && typeof value === "object" && value && "amount" in value) {
        const length = value as { amount: number; unit: string };
        return length.unit === "ft" ? distance.format(length.amount) : `${number(length.amount)} m`;
      } else if (track.valueType === "BONUS" && typeof value === "number") {
        text = `${value >= 0 ? "+" : "−"}${number(Math.abs(value))}`;
      } else if (typeof value === "number") {
        text = number(value);
      } else {
        text = String(value);
      }
      return track.unit ? `${text} ${track.unit}` : text;
    },
    /** Ability requirements of taking the class as another class ("Stärke 13 und Charisma 13"). */
    multiclassRequirements: (multiclass: ClassDetail["multiclass"]) =>
      list(
        multiclass.abilityRequirements.map((requirement) => `${rules.ability(requirement.ability)} ${number(requirement.minimum)}`),
        multiclass.combinationMode === "ANY" ? "disjunction" : "conjunction",
      ),
  };
}
