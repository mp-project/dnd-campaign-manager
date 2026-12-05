/**
 * The vocabulary of the rules shared by content modules (items, spells, later characters): ability
 * keys, damage types, conditions, senses, movement modes, die faces and the values effects change
 * (`ac`, `save.dex`, `ability.str` …). Effects store these keys; whoever reads them reads the same
 * keys. Labels come from `useRuleLabels` (`common.rules.*`).
 */

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];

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

export const CONDITIONS = [
  "BLINDED",
  "CHARMED",
  "DEAFENED",
  "EXHAUSTION",
  "FRIGHTENED",
  "GRAPPLED",
  "INCAPACITATED",
  "INVISIBLE",
  "PARALYZED",
  "PETRIFIED",
  "POISONED",
  "PRONE",
  "RESTRAINED",
  "STUNNED",
  "UNCONSCIOUS",
] as const;

export const SENSES = ["DARKVISION", "BLINDSIGHT", "TREMORSENSE", "TRUESIGHT"] as const;
export const MOVEMENT_MODES = ["WALK", "FLY", "SWIM", "CLIMB", "BURROW"] as const;
export const ADVANTAGE_MODES = ["ADVANTAGE", "DISADVANTAGE"] as const;
export const DIE_FACES = [2, 3, 4, 6, 8, 10, 12, 20, 100] as const;

/** Values a bonus (`MODIFIER`) changes. */
export const MODIFIER_STATS = [
  "ac",
  "attack",
  "damage",
  "spell.attack",
  "spell.dc",
  "save.all",
  ...ABILITIES.map((ability) => `save.${ability}`),
  ...ABILITIES.map((ability) => `ability.${ability}`),
  "initiative",
  "speed",
  "hp.max",
] as const;
/** Values an effect sets (`BASE_VALUE`, the highest applies). */
export const BASE_VALUE_STATS = [...ABILITIES.map((ability) => `ability.${ability}`), "ac", "speed"] as const;
/** Rolls with advantage or disadvantage. */
export const ADVANTAGE_TARGETS = [
  "attack",
  "initiative",
  "concentration",
  "save.all",
  ...ABILITIES.map((ability) => `save.${ability}`),
  ...ABILITIES.map((ability) => `check.${ability}`),
] as const;
