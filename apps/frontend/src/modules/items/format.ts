import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";

import { useWeight } from "@/modules/campaign-settings/weight";

import type { ItemListItem } from "./api";

/** Texts of an item's values shared by list and dialog (price, weight, dice). */
export function useItemFormat() {
  const weight = useWeight();
  const { number } = useFormat();
  const rules = useRuleLabels();

  return {
    cost: (item: Pick<ItemListItem, "costAmount" | "costCurrency">) =>
      item.costAmount === null ? "" : `${number(item.costAmount)} ${item.costCurrency ? rules.currency(item.costCurrency) : ""}`.trim(),
    weight: (pounds: number | null) => (pounds === null ? "" : weight.format(pounds)),
    dice: rules.dice,
  };
}
