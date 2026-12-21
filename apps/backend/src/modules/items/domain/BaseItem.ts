import type { BaseItemChoice } from "#src/modules/items/domain/dto/ItemDefinitionDto";
import type { ItemRow } from "#src/modules/items/domain/repository/ItemsRepository";

/** The columns a magic item takes from its base: what the weapon or armor is without magic. */
const BASE_COLUMNS = [
  "category",
  "weaponCategory",
  "weaponCombatType",
  "damageDiceCount",
  "damageDiceFaces",
  "damageFixed",
  "damageType",
  "versatileDiceFaces",
  "weaponProperties",
  "rangeNormal",
  "rangeLong",
  "masteryProperty",
  "armorCategory",
  "baseArmorClass",
  "dexterityMode",
  "dexterityCap",
  "strengthRequirement",
  "stealthDisadvantage",
] as const satisfies readonly (keyof ItemRow)[];

type BaseColumns = Pick<ItemRow, (typeof BASE_COLUMNS)[number] | "weight">;

/** Whether an item can be the base: not magical itself and within the choice (an empty list allows any). */
export function fitsBaseChoice(
  choice: BaseItemChoice,
  item: {
    assetId: string;
    category: string;
    isMagical: boolean;
    weaponCategory: string | null;
    weaponCombatType: string | null;
    armorCategory: string | null;
  },
): boolean {
  const within = (allowed: readonly string[], value: string | null) =>
    allowed.length === 0 || (value !== null && allowed.includes(value));

  return (
    !item.isMagical &&
    item.category === choice.category &&
    within(choice.itemAssetIds, item.assetId) &&
    (choice.category === "WEAPON"
      ? within(choice.weaponCategories, item.weaponCategory) && within(choice.combatTypes, item.weaponCombatType)
      : within(choice.armorCategories, item.armorCategory))
  );
}

/**
 * A magic item made of the base chosen for an instance ("Weapon +1" as a longsword): the base's
 * category, weapon and armor columns, and its weight when the item names none. Unchanged without a
 * base, or when the item no longer asks for one.
 */
export function withBaseItem<T extends BaseColumns & { baseItem: unknown }>(item: T, base: BaseColumns | null): T {
  if (item.baseItem === null || base === null) return item;

  return {
    ...item,
    ...Object.fromEntries(BASE_COLUMNS.map((column) => [column, base[column]])),
    weight: item.weight ?? base.weight,
  };
}
