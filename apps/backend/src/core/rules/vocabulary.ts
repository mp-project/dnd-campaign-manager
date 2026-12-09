/**
 * The vocabulary of creatures shared by the modules that describe them (stat blocks of actors,
 * monsters, later characters): abilities, skills, sizes, creature types, alignments, damage types,
 * conditions, senses, movement modes and challenge ratings. Codes are stored as written here; the
 * frontend reads the same codes (`@/core/rules/vocabulary`). Imported with relative paths by table
 * files (drizzle-kit resolves no subpath imports), so this file imports nothing.
 */

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];

/** Skills as content stores them (backgrounds, stat blocks), with the ability they use. */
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
type Skill = keyof typeof SKILL_ABILITIES;
export const SKILLS = Object.keys(SKILL_ABILITIES) as [Skill, ...Skill[]];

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
export const CURRENCIES = ["CP", "SP", "EP", "GP", "PP"] as const;

/**
 * Challenge ratings with the experience a defeated creature is worth and its proficiency bonus.
 * The table is the same in the 2014 and 2024 rules.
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
export type ChallengeRating = keyof typeof CHALLENGE_RATINGS;
/** In ascending order. */
export const CHALLENGE_RATING_CODES = Object.keys(CHALLENGE_RATINGS).sort(
  (left, right) => challengeValue(left as ChallengeRating) - challengeValue(right as ChallengeRating),
) as [ChallengeRating, ...ChallengeRating[]];

/** A challenge rating as a number for sorting and ranges (`1/4` → 0.25). */
export function challengeValue(rating: ChallengeRating): number {
  const [numerator, denominator] = rating.split("/").map(Number);

  return denominator ? (numerator as number) / denominator : (numerator as number);
}
