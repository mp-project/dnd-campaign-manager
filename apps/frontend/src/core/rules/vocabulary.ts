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
  "ac.armored",
  "attack",
  "attack.melee",
  "attack.ranged",
  "damage",
  "damage.melee",
  "damage.ranged",
  "spell.attack",
  "spell.dc",
  "save.all",
  ...ABILITIES.map((ability) => `save.${ability}`),
  ...ABILITIES.map((ability) => `ability.${ability}`),
  "check.unproficient",
  "initiative",
  "speed",
  "speed.unarmored",
  "hp.max",
] as const;
/** Whether a value is an ability score itself, so a bonus on it may stop at a score. */
export const isAbilityScore = (stat: string) => ABILITIES.some((ability) => stat === `ability.${ability}`);
/** Values an effect sets (`BASE_VALUE`, the highest applies). */
export const BASE_VALUE_STATS = [...ABILITIES.map((ability) => `ability.${ability}`), "ac", "ac.unarmored", "speed"] as const;
/** Rolls with advantage or disadvantage. */
export const ADVANTAGE_TARGETS = [
  "attack",
  "initiative",
  "concentration",
  "save.all",
  ...ABILITIES.map((ability) => `save.${ability}`),
  ...ABILITIES.map((ability) => `check.${ability}`),
] as const;

/**
 * Challenge ratings with the experience a defeated creature is worth and its proficiency bonus
 * (the same in 2014 and 2024; as the backend's `#core/rules/vocabulary`).
 */
export const CHALLENGE_RATINGS = {
  "0": { experience: 10, proficiencyBonus: 2 },
  "1/8": { experience: 25, proficiencyBonus: 2 },
  "1/4": { experience: 50, proficiencyBonus: 2 },
  "1/2": { experience: 100, proficiencyBonus: 2 },
  "1": { experience: 200, proficiencyBonus: 2 },
  "2": { experience: 450, proficiencyBonus: 2 },
  "3": { experience: 700, proficiencyBonus: 2 },
  "4": { experience: 1_100, proficiencyBonus: 2 },
  "5": { experience: 1_800, proficiencyBonus: 3 },
  "6": { experience: 2_300, proficiencyBonus: 3 },
  "7": { experience: 2_900, proficiencyBonus: 3 },
  "8": { experience: 3_900, proficiencyBonus: 3 },
  "9": { experience: 5_000, proficiencyBonus: 4 },
  "10": { experience: 5_900, proficiencyBonus: 4 },
  "11": { experience: 7_200, proficiencyBonus: 4 },
  "12": { experience: 8_400, proficiencyBonus: 4 },
  "13": { experience: 10_000, proficiencyBonus: 5 },
  "14": { experience: 11_500, proficiencyBonus: 5 },
  "15": { experience: 13_000, proficiencyBonus: 5 },
  "16": { experience: 15_000, proficiencyBonus: 5 },
  "17": { experience: 18_000, proficiencyBonus: 6 },
  "18": { experience: 20_000, proficiencyBonus: 6 },
  "19": { experience: 22_000, proficiencyBonus: 6 },
  "20": { experience: 25_000, proficiencyBonus: 6 },
  "21": { experience: 33_000, proficiencyBonus: 7 },
  "22": { experience: 41_000, proficiencyBonus: 7 },
  "23": { experience: 50_000, proficiencyBonus: 7 },
  "24": { experience: 62_000, proficiencyBonus: 7 },
  "25": { experience: 75_000, proficiencyBonus: 8 },
  "26": { experience: 90_000, proficiencyBonus: 8 },
  "27": { experience: 105_000, proficiencyBonus: 8 },
  "28": { experience: 120_000, proficiencyBonus: 8 },
  "29": { experience: 135_000, proficiencyBonus: 9 },
  "30": { experience: 155_000, proficiencyBonus: 9 },
} as const;
export type ChallengeRatingCode = keyof typeof CHALLENGE_RATINGS;
/** The challenge ratings in ascending order (object keys would put whole numbers before fractions). */
export const CHALLENGE_RATING_CODES = [
  "0",
  "1/8",
  "1/4",
  "1/2",
  ...Array.from({ length: 30 }, (_, index) => String(index + 1)),
] as ChallengeRatingCode[];
