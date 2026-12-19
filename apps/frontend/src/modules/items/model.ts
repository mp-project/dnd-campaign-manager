import type { IconName } from "@/components/base/iconNames";
import type { BadgeTone } from "@/components/base/types";

import type { ItemCategory, ItemRarity } from "./api";
import type { MessageKey } from "@/core/i18n/keys";

/** Icon and tone per category; labels are `items.categories.<CODE>`. */
/** The most pieces one stack holds (the API refuses more with 409 `quantityLimit`). */
export const ITEM_MAX_QUANTITY = 1_000_000;

export const ITEM_CATEGORY_LOOK: Record<ItemCategory, { icon: IconName; tone: BadgeTone }> = {
  WEAPON: { icon: "ui-swords", tone: "rose" },
  ARMOR: { icon: "ui-shield", tone: "blue" },
  SHIELD: { icon: "ui-shield", tone: "blue" },
  TOOL: { icon: "orig-zahnrad", tone: "sand" },
  ADVENTURING_GEAR: { icon: "ui-compass", tone: "sand" },
  CONTAINER: { icon: "orig-truhe", tone: "sand" },
  CONSUMABLE: { icon: "ui-potion", tone: "green" },
  MOUNT: { icon: "ui-hand", tone: "neutral" },
  VEHICLE: { icon: "ui-move", tone: "neutral" },
  TREASURE: { icon: "ui-star", tone: "gold" },
  MAGIC_ITEM: { icon: "ui-sparkle", tone: "violet" },
  CUSTOM: { icon: "orig-gegenstand-truhe", tone: "neutral" },
};
export const ITEM_CATEGORIES = Object.keys(ITEM_CATEGORY_LOOK) as ItemCategory[];

/** Tone per rarity; labels are `items.rarities.<CODE>`. */
export const ITEM_RARITY_TONE: Record<ItemRarity, BadgeTone> = {
  COMMON: "neutral",
  UNCOMMON: "green",
  RARE: "blue",
  VERY_RARE: "violet",
  LEGENDARY: "gold",
  ARTIFACT: "rose",
  VARIES: "outline",
};
export const ITEM_RARITIES = Object.keys(ITEM_RARITY_TONE) as ItemRarity[];

// Value lists of the editor, in the order they are offered; labels in `items.<list>.<CODE>`.
export const WEAPON_CATEGORIES = ["SIMPLE", "MARTIAL"] as const;
export const COMBAT_TYPES = ["MELEE", "RANGED"] as const;
export const WEAPON_PROPERTIES = [
  "AMMUNITION",
  "FINESSE",
  "HEAVY",
  "LIGHT",
  "LOADING",
  "REACH",
  "SPECIAL",
  "THROWN",
  "TWO_HANDED",
  "VERSATILE",
] as const;
export const MASTERIES = ["CLEAVE", "GRAZE", "NICK", "PUSH", "SAP", "SLOW", "TOPPLE", "VEX"] as const;
export const ARMOR_CATEGORIES = ["LIGHT", "MEDIUM", "HEAVY"] as const;
export const DEXTERITY_MODES = ["FULL", "CAPPED", "NONE"] as const;
export const TOOL_CATEGORIES = ["ARTISANS_TOOLS", "GAMING_SET", "MUSICAL_INSTRUMENT", "OTHER"] as const;
export const CAPACITY_UNITS = ["CUBIC_FEET", "GALLONS", "PINTS", "PIECES"] as const;
/** What the base of a magic item can be. */
export const BASE_ITEM_CATEGORIES = ["WEAPON", "ARMOR"] as const;
export const MAGIC_ITEM_TYPES = ["ARMOR", "POTION", "RING", "ROD", "SCROLL", "STAFF", "WAND", "WEAPON", "WONDROUS_ITEM"] as const;
/**
 * Attunement is a yes/no (decision of 06.12.): an item requires it (`REQUIRED`) or not (`NONE`).
 * Lists, dialog, filter and editor name it only where it is required, all with the one text
 * `ATTUNEMENT_LABEL`, so its wording changes in one place.
 */
export const ATTUNEMENT_REQUIRED = "REQUIRED" as const;
export const ATTUNEMENT_LABEL = "items.attunement.required" as const satisfies MessageKey;
