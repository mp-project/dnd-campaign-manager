import type { IconName } from "@/components/base/iconNames";

import type { SpellSchool } from "./api";

/** Icon per school (as in the clickdummy); labels are `spells.schools.<CODE>`. */
export const SPELL_SCHOOL_ICON: Record<SpellSchool, IconName> = {
  ABJURATION: "ui-shield",
  CONJURATION: "orig-stern",
  DIVINATION: "ui-eye",
  ENCHANTMENT: "ui-heart",
  EVOCATION: "ui-sparkle",
  ILLUSION: "ui-eye-off",
  NECROMANCY: "orig-totenkopf",
  TRANSMUTATION: "ui-refresh",
};
export const SPELL_SCHOOLS = Object.keys(SPELL_SCHOOL_ICON) as SpellSchool[];
/** 0 is a cantrip. */
export const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
