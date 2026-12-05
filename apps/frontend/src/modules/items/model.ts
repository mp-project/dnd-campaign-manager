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
