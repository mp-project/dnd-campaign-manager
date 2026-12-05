import type { IconName } from "@/components/base/iconNames";
import type { BadgeTone } from "@/components/base/types";

import type { ItemCategory, ItemRarity } from "./api";

/** Icon and tone per category; labels are `items.categories.<CODE>`. */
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
export const CURRENCIES = ["CP", "SP", "EP", "GP", "PP"] as const;
export const WEAPON_CATEGORIES = ["SIMPLE", "MARTIAL"] as const;
export const COMBAT_TYPES = ["MELEE", "RANGED"] as const;
export const DAMAGE_TYPES = [
  "ACID",
  "BLUDGEONING",
  "COLD",
  "FIRE",
  "FORCE",
  "LIGHTNING",
  "NECROTIC",
  "PIERCING",
  "POISON",
  "PSYCHIC",
  "RADIANT",
  "SLASHING",
  "THUNDER",
] as const;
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
export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export const CAPACITY_UNITS = ["CUBIC_FEET", "GALLONS", "PINTS", "PIECES"] as const;
export const MAGIC_ITEM_TYPES = ["ARMOR", "POTION", "RING", "ROD", "SCROLL", "STAFF", "WAND", "WEAPON", "WONDROUS_ITEM"] as const;
export const ATTUNEMENT_MODES = ["NONE", "OPTIONAL", "REQUIRED"] as const;
/** Tone of the attunement in lists: required stands out, none stays quiet. */
export const ITEM_ATTUNEMENT_TONE: Record<(typeof ATTUNEMENT_MODES)[number], BadgeTone> = {
  NONE: "neutral",
  OPTIONAL: "outline",
  REQUIRED: "green",
};
