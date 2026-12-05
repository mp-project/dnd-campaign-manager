import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { ItemListItem } from "./api";

/** Texts of an item's values shared by list and dialog (price, weight, dice). */
export function useItemFormat() {
  const { t } = useAppI18n();
  const { number } = useFormat();

  return {
    // i18n-dynamic: items.currencies.*
    cost: (item: Pick<ItemListItem, "costAmount" | "costCurrency">) =>
      item.costAmount === null ? "" : `${number(item.costAmount)} ${item.costCurrency ? t(`items.currencies.${item.costCurrency}`) : ""}`.trim(),
    weight: (weight: number | null) => (weight === null ? "" : t("items.dialog.weightValue", { weight: number(weight) })),
    dice: (count: number, faces: number) => t("items.dialog.dice", { count, faces }),
  };
}
