import { useAppI18n } from "@/core/i18n";

import { ABILITIES, ADVANTAGE_MODES, ALIGNMENTS, ARMOR_TRAININGS, CONDITIONS, CREATURE_SIZES, CREATURE_TYPES, CURRENCIES, DAMAGE_TYPES, LANGUAGES, MOVEMENT_MODES, SENSES, SKILLS, WEAPON_TRAININGS } from "./vocabulary";

/** Kinds of things an effect grants (`GRANT`); modules offer the ones that fit their content. */
const GRANT_KINDS = [
  "RESISTANCE",
  "IMMUNITY",
  "VULNERABILITY",
  "CONDITION_IMMUNITY",
  "CONDITION",
  "SENSE",
  "LANGUAGE",
  "PROFICIENCY",
  "ITEM_PROFICIENCY",
  "SPELL",
] as const;

const PLAIN_STATS: Record<string, string> = {
  ac: "common.rules.stats.ac",
  "ac.armored": "common.rules.stats.acArmored",
  "ac.unarmored": "common.rules.stats.acUnarmored",
  "check.unproficient": "common.rules.stats.checkUnproficient",
  attack: "common.rules.stats.attack",
  "attack.melee": "common.rules.stats.attackMelee",
  "attack.ranged": "common.rules.stats.attackRanged",
  damage: "common.rules.stats.damage",
  "damage.melee": "common.rules.stats.damageMelee",
  "damage.ranged": "common.rules.stats.damageRanged",
  "spell.attack": "common.rules.stats.spellAttack",
  "spell.dc": "common.rules.stats.spellDc",
  "save.all": "common.rules.stats.saveAll",
  initiative: "common.rules.stats.initiative",
  speed: "common.rules.stats.speed",
  "speed.unarmored": "common.rules.stats.speedUnarmored",
  "hp.max": "common.rules.stats.hpMax",
  concentration: "common.rules.stats.concentration",
};

/**
 * Names of the rules' vocabulary (`@/core/rules/vocabulary`) in the reader's language. A key the
 * app doesn't know (stored by another tool, a later version) shows as it is stored.
 */
export function useRuleLabels() {
  const { t } = useAppI18n();
  const labelOf =
    (list: readonly string[], prefix: string) =>
    (key: string): string =>
      // i18n-dynamic: common.rules.abilities.*, common.rules.damageTypes.*, common.rules.conditions.*, common.rules.senses.*, common.rules.movementModes.*, common.rules.grantTypes.*, common.rules.advantageModes.*, common.rules.currencies.*, common.rules.skills.*, common.rules.languages.*, common.rules.armor.*, common.rules.weapons.*, common.rules.sizes.*, common.rules.creatureTypes.*, common.rules.alignments.*
      list.includes(key) ? t(`${prefix}.${key}` as never) : key;
  const ability = labelOf(ABILITIES, "common.rules.abilities");
  return {
    ability,
    damageType: labelOf(DAMAGE_TYPES, "common.rules.damageTypes"),
    condition: labelOf(CONDITIONS, "common.rules.conditions"),
    sense: labelOf(SENSES, "common.rules.senses"),
    size: labelOf(CREATURE_SIZES, "common.rules.sizes"),
    creatureType: labelOf(CREATURE_TYPES, "common.rules.creatureTypes"),
    alignment: labelOf(ALIGNMENTS, "common.rules.alignments"),
    movementMode: labelOf(MOVEMENT_MODES, "common.rules.movementModes"),
    grantType: labelOf(GRANT_KINDS, "common.rules.grantTypes"),
    advantageMode: labelOf(ADVANTAGE_MODES, "common.rules.advantageModes"),
    /** A currency's short name (`GM`, `gp`). */
    currency: labelOf(CURRENCIES, "common.rules.currencies"),
    skill: labelOf(SKILLS, "common.rules.skills"),
    language: labelOf(LANGUAGES, "common.rules.languages"),
    /** Armor training (`light` … `shield`). */
    armor: labelOf(ARMOR_TRAININGS, "common.rules.armor"),
    /** Weapon proficiency of a whole category (`simple`, `martial`). */
    weapon: labelOf(WEAPON_TRAININGS, "common.rules.weapons"),
    /** Dice as the rules write them (`2W6`, `2d6`); without a count only the die (`W6`). */
    dice: (count: number | string, faces: number | string) => t("common.rules.dice", { count, faces }),
    /** A value effects change (`ac`, `save.dex`, `ability.str` …). */
    stat: (stat: string): string => {
      const plain = PLAIN_STATS[stat];
      // i18n-dynamic: common.rules.stats.*
      if (plain) return t(plain as never);
      const [group, key, variant] = stat.split(".");
      if (group === "check" && key && variant === "unproficient") return t("common.rules.stats.checkAbilityUnproficient", { ability: ability(key) });
      if (key && (ABILITIES as readonly string[]).includes(key) && (group === "save" || group === "ability" || group === "check")) {
        return t(`common.rules.stats.${group}`, { ability: ability(key) });
      }
      if (group === "skill" && key) return t("common.rules.stats.skill", { skill: labelOf(SKILLS, "common.rules.skills")(key) });
      return stat;
    },
  };
}
