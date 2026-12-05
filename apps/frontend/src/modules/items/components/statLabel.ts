import { useAppI18n } from "@/core/i18n";

import { ABILITIES } from "../model";

type Ability = (typeof ABILITIES)[number];
const ABILITY_SET = new Set<string>(ABILITIES);
const PLAIN: Record<string, string> = {
  ac: "items.parts.stats.ac",
  attack: "items.parts.stats.attack",
  damage: "items.parts.stats.damage",
  "spell.attack": "items.parts.stats.spellAttack",
  "spell.dc": "items.parts.stats.spellDc",
  "save.all": "items.parts.stats.saveAll",
  initiative: "items.parts.stats.initiative",
  speed: "items.parts.stats.speed",
  "hp.max": "items.parts.stats.hpMax",
  concentration: "items.parts.stats.concentration",
};

/**
 * Names a value effects change (`ac`, `save.dex`, `ability.str` …) in the reader's language; a key
 * the editor doesn't know shows as it is stored.
 */
export function useStatLabel(): (stat: string) => string {
  const { t } = useAppI18n();
  return (stat) => {
    const plain = PLAIN[stat];
    // i18n-dynamic: items.parts.stats.*
    if (plain) return t(plain as never);
    const [group, ability] = stat.split(".");
    if (ability && ABILITY_SET.has(ability) && (group === "save" || group === "ability" || group === "check")) {
      // i18n-dynamic: items.abilities.*
      return t(`items.parts.stats.${group}`, { ability: t(`items.abilities.${ability as Ability}`) });
    }
    return stat;
  };
}
