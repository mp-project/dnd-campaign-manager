/**
 * The vocabulary of the rules shared by content modules (items, spells, later characters): ability
 * keys, damage types, conditions, senses, movement modes, die faces and the values effects change
 * (`ac`, `save.dex`, `ability.str` …). Effects store these keys; whoever reads them reads the same
 * keys. Labels come from `useRuleLabels` (`common.rules.*`).
 */

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];

export const CURRENCIES = ["CP", "SP", "EP", "GP", "PP"] as const;

/** Armor training codes of proficiencies (classes, later characters); the categories of armor items. */
export const ARMOR_TRAININGS = ["light", "medium", "heavy", "shield"] as const;
/** Weapon proficiency codes for whole categories; single weapons are items. */
export const WEAPON_TRAININGS = ["simple", "martial"] as const;

/** Skills as content stores them (backgrounds, later classes and characters), with their ability. */
export const SKILL_ABILITIES = {
  acrobatics: "dex",
  "animal-handling": "wis",
  arcana: "int",
  athletics: "str",
  deception: "cha",
  history: "int",
  insight: "wis",
  intimidation: "cha",
  investigation: "int",
  medicine: "wis",
  nature: "int",
  perception: "wis",
  performance: "cha",
  persuasion: "cha",
  religion: "int",
  "sleight-of-hand": "dex",
  stealth: "dex",
  survival: "wis",
} as const satisfies Record<string, Ability>;
export const SKILLS = Object.keys(SKILL_ABILITIES) as (keyof typeof SKILL_ABILITIES)[];

/** The languages of the rules (standard first, then rare ones); content may store others. */
export const LANGUAGES = [
  "common",
  "common-sign-language",
  "draconic",
  "dwarvish",
  "elvish",
  "giant",
  "gnomish",
  "goblin",
  "halfling",
  "orc",
  "abyssal",
  "celestial",
  "deep-speech",
  "druidic",
  "infernal",
  "primordial",
  "sylvan",
  "thieves-cant",
  "undercommon",
] as const;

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

/** Sizes of creatures, as stat blocks store them. */
export const CREATURE_SIZES = ["TINY", "SMALL", "MEDIUM", "LARGE", "HUGE", "GARGANTUAN"] as const;
export const CREATURE_TYPES = [
  "ABERRATION",
  "BEAST",
  "CELESTIAL",
  "CONSTRUCT",
  "DRAGON",
  "ELEMENTAL",
  "FEY",
  "FIEND",
  "GIANT",
  "HUMANOID",
  "MONSTROSITY",
  "OOZE",
  "PLANT",
  "UNDEAD",
] as const;
export const ALIGNMENTS = [
  "LAWFUL_GOOD",
  "NEUTRAL_GOOD",
  "CHAOTIC_GOOD",
  "LAWFUL_NEUTRAL",
  "NEUTRAL",
  "CHAOTIC_NEUTRAL",
  "LAWFUL_EVIL",
  "NEUTRAL_EVIL",
  "CHAOTIC_EVIL",
  "UNALIGNED",
  "ANY",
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
