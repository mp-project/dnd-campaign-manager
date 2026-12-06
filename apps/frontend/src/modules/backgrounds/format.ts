import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CURRENCIES } from "@/core/rules/vocabulary";

import type { BackgroundDetail } from "./api";

type AbilityRule = BackgroundDetail["abilityRule"];
type ProficiencyGrant = BackgroundDetail["proficiencyGrants"][number];
type FeatGrant = BackgroundDetail["featGrants"][number];
type EquipmentOption = BackgroundDetail["equipmentOptions"][number];
type EquipmentEntry = EquipmentOption["entries"][number];
/** The current name of a referenced asset, or how to call one the reader can't see. */
type NameOf = (assetId: string) => string;

/** Every asset a background names: tools, feats, features and items, to look up their names. */
export function backgroundAssets(background: {
  proficiencyGrants: readonly { options: readonly { assetId: string | null }[] }[];
  featGrants: readonly Pick<FeatGrant, "featAssetId" | "optionFilter">[];
  featureGrants: readonly { featureAssetId: string; targetFeatureAssetId: string | null }[];
  equipmentOptions: readonly { entries: readonly Pick<EquipmentEntry, "itemAssetId" | "choiceFilter">[] }[];
}): string[] {
  return [
    ...background.proficiencyGrants.flatMap((grant) => grant.options.flatMap((option) => (option.assetId ? [option.assetId] : []))),
    ...background.featGrants.flatMap((grant) => [
      ...(grant.featAssetId ? [grant.featAssetId] : []),
      ...(grant.optionFilter?.featAssetIds ?? []),
    ]),
    ...background.featureGrants.flatMap((grant) => [grant.featureAssetId, ...(grant.targetFeatureAssetId ? [grant.targetFeatureAssetId] : [])]),
    ...background.equipmentOptions.flatMap((option) =>
      option.entries.flatMap((entry) => [...(entry.itemAssetId ? [entry.itemAssetId] : []), ...(entry.choiceFilter?.itemAssetIds ?? [])]),
    ),
  ];
}

/** Texts of a background's parts shared by the dialog (and later the character sheet). */
export function useBackgroundFormat() {
  const { t } = useAppI18n();
  const { number, list } = useFormat();
  const rules = useRuleLabels();

  // i18n-dynamic: items.categories.*, items.toolCategories.*, feats.categories.*
  const itemCategory = (category: string) => t(`items.categories.${category}` as never);
  const toolCategory = (category: string) => t(`items.toolCategories.${category}` as never);

  /** Amounts of coins from the largest to the smallest coin, like a price: "8 GM, 5 SM". */
  const money = (amounts: Partial<Record<string, number>> | null) =>
    [...CURRENCIES]
      .reverse()
      .flatMap((currency) => (amounts?.[currency] ? [`${number(amounts[currency]!)} ${rules.currency(currency)}`] : []))
      .join(", ");

  const proficiencyName = (grant: ProficiencyGrant, option: ProficiencyGrant["options"][number], nameOf: NameOf) => {
    if (option.assetId) return nameOf(option.assetId);
    const code = option.code ?? "";
    if (grant.type === "SKILL") return rules.skill(code);
    if (grant.type === "LANGUAGE") return rules.language(code);
    return code;
  };

  const entry = (item: EquipmentEntry, nameOf: NameOf) => {
    const quantity = item.quantity > 1 ? `${number(item.quantity)} × ` : "";
    if (item.itemAssetId) return `${quantity}${nameOf(item.itemAssetId)}`;
    const filter = item.choiceFilter;
    const kinds = [
      ...(filter?.categories ?? []).map(itemCategory),
      ...(filter?.toolCategories ?? []).map(toolCategory),
      ...(filter?.itemAssetIds ?? []).map(nameOf),
    ];
    return `${quantity}${t("backgrounds.format.itemOfChoice", { kinds: list(kinds, "disjunction") })}`;
  };

  return {
    money,

    /** The ability score increases, or "" when the background gives none (2014). */
    abilityRule: (rule: AbilityRule): string => {
      if (rule.mode === "FIXED") {
        return list(rule.increases.map((increase) => `${rules.ability(increase.ability)} +${number(increase.amount)}`));
      }
      if (rule.mode === "CHOOSE_2024") {
        return t("backgrounds.format.chooseAbilities", {
          total: number(rule.totalIncrease),
          abilities: list(rule.allowedAbilities.map(rules.ability)),
          maximum: number(rule.maximumPerAbility),
        });
      }
      return "";
    },

    /** A proficiency grant: what the character gets, or how many of what to choose. */
    proficiency: (grant: ProficiencyGrant, nameOf: NameOf): string => {
      const names = grant.options.map((option) => proficiencyName(grant, option, nameOf));
      if (grant.selectionMode === "FIXED") return list(names);
      const count = grant.choiceCount ?? 1;
      // i18n-dynamic: backgrounds.format.chooseAny.*
      if (!names.length) return t(`backgrounds.format.chooseAny.${grant.type}`, count, { count: number(count) });
      return t("backgrounds.format.chooseOf", { count: number(count), options: list(names, "disjunction") });
    },

    /** A feat grant: the feat, or the feats to choose from. */
    feat: (grant: FeatGrant, nameOf: NameOf): string => {
      if (grant.featAssetId) return nameOf(grant.featAssetId);
      const filter = grant.optionFilter;
      if (!filter) return "";
      if (filter.featAssetIds.length) return t("backgrounds.format.featOf", { feats: list(filter.featAssetIds.map(nameOf), "disjunction") });
      return t("backgrounds.format.featOfCategory", {
        categories: list(filter.categories.map((category) => t(`feats.categories.${category}` as never)), "disjunction"),
      });
    },

    /** What an equipment option holds: its items, then its coins. */
    equipment: (option: EquipmentOption, nameOf: NameOf): string => {
      const items = list(option.entries.map((item) => entry(item, nameOf)));
      const coins = option.currency ? money(option.currency) : "";
      if (items && coins) return t("backgrounds.format.itemsAndCoins", { items, coins });
      return items || coins;
    },
  };
}
