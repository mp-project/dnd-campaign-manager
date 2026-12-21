import { CHALLENGE_RATINGS, type ChallengeRatingCode } from "@/core/rules/vocabulary";


/** The two editions a tool can follow. */
export type ToolEdition = "2014" | "2024";

/** One scale for both editions: 2024's low, moderate, high and beyond high are easy to deadly. */
export type EncounterRating = "TRIVIAL" | "EASY" | "MEDIUM" | "HARD" | "DEADLY";

/** Experience thresholds per character by level (index 0 = level 1): easy, medium, hard, deadly. */
const THRESHOLDS_2014: readonly (readonly [number, number, number, number])[] = [
  [25, 50, 75, 100],
  [50, 100, 150, 200],
  [75, 150, 225, 400],
  [125, 250, 375, 500],
  [250, 500, 750, 1_100],
  [300, 600, 900, 1_400],
  [350, 750, 1_100, 1_700],
  [450, 900, 1_400, 2_100],
  [550, 1_100, 1_600, 2_400],
  [600, 1_200, 1_900, 2_800],
  [800, 1_600, 2_400, 3_600],
  [1_000, 2_000, 3_000, 4_500],
  [1_100, 2_200, 3_400, 5_100],
  [1_250, 2_500, 3_800, 5_700],
  [1_400, 2_800, 4_300, 6_400],
  [1_600, 3_200, 4_800, 7_200],
  [2_000, 3_900, 5_900, 8_800],
  [2_100, 4_200, 6_300, 9_500],
  [2_400, 4_900, 7_300, 10_900],
  [2_800, 5_700, 8_500, 12_700],
];

/** Experience budget per character by level (index 0 = level 1): low, moderate, high (SRD 5.2). */
export const BUDGETS_2024: readonly (readonly [number, number, number])[] = [
  [50, 75, 100],
  [100, 150, 200],
  [150, 225, 400],
  [250, 375, 500],
  [500, 750, 1_100],
  [600, 1_000, 1_400],
  [750, 1_300, 1_700],
  [1_000, 1_700, 2_100],
  [1_300, 2_000, 2_600],
  [1_600, 2_300, 3_100],
  [1_900, 2_900, 4_100],
  [2_200, 3_700, 4_700],
  [2_600, 4_200, 5_400],
  [2_900, 4_900, 6_200],
  [3_300, 5_400, 7_800],
  [3_800, 6_100, 9_800],
  [4_500, 7_200, 11_700],
  [5_000, 8_700, 14_200],
  [5_500, 10_700, 17_200],
  [6_400, 13_200, 22_000],
];

const MULTIPLIERS_2014 = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5] as const;

export type EncounterMonster = { rating: ChallengeRatingCode; count: number };

export type EncounterResult = {
  monsterCount: number;
  /** The monsters' experience added up: what the party earns. */
  experience: number;
  /** What is compared: times the multiplier (2014), else the experience. */
  adjustedExperience: number;
  multiplier: number | null;
  /** The party's thresholds (2014) or budgets (2024); 2024 has no deadly one. */
  thresholds: { EASY: number; MEDIUM: number; HARD: number; DEADLY: number | null };
  /** Null without monsters. */
  rating: EncounterRating | null;
};

const levelIndexOf = (level: number) => Math.min(Math.max(Math.trunc(level), 1), 20) - 1;

function multiplier2014(monsterCount: number, partySize: number): number {
  const base = monsterCount === 1 ? 1 : monsterCount === 2 ? 2 : monsterCount <= 6 ? 3 : monsterCount <= 10 ? 4 : monsterCount <= 14 ? 5 : 6;
  const step = partySize < 3 ? 1 : partySize >= 6 ? -1 : 0;
  return MULTIPLIERS_2014[Math.min(Math.max(base + step, 0), MULTIPLIERS_2014.length - 1)] as number;
}

/**
 * How hard the monsters are for a party of `size` characters of `level`, by the edition's method.
 * A copy of the backend's `rateEncounter` (`#core/rules/encounterDifficulty`) on purpose, so the
 * public tools never ask the API; `encounterRules.test.ts` keeps both equal.
 */
export function rateEncounter(edition: ToolEdition, party: { size: number; level: number }, monsters: readonly EncounterMonster[]): EncounterResult {
  const counted = monsters.filter((monster) => monster.count > 0);
  const monsterCount = counted.reduce((sum, monster) => sum + monster.count, 0);
  const experience = counted.reduce((sum, monster) => sum + CHALLENGE_RATINGS[monster.rating].experience * monster.count, 0);
  const levelIndex = levelIndexOf(party.level);
  const size = Math.max(Math.trunc(party.size), 1);

  if (edition === "2014") {
    const [easy, medium, hard, deadly] = (THRESHOLDS_2014[levelIndex] as readonly number[]).map((value) => value * size) as [number, number, number, number];
    const multiplier = monsterCount === 0 ? 1 : multiplier2014(monsterCount, size);
    const adjustedExperience = Math.round(experience * multiplier);
    const rating: EncounterRating | null =
      monsterCount === 0
        ? null
        : adjustedExperience >= deadly
          ? "DEADLY"
          : adjustedExperience >= hard
            ? "HARD"
            : adjustedExperience >= medium
              ? "MEDIUM"
              : adjustedExperience >= easy
                ? "EASY"
                : "TRIVIAL";
    return { monsterCount, experience, adjustedExperience, multiplier, thresholds: { EASY: easy, MEDIUM: medium, HARD: hard, DEADLY: deadly }, rating };
  }

  const [low, moderate, high] = (BUDGETS_2024[levelIndex] as readonly number[]).map((value) => value * size) as [number, number, number];
  const rating: EncounterRating | null =
    monsterCount === 0 ? null : experience <= low ? "EASY" : experience <= moderate ? "MEDIUM" : experience <= high ? "HARD" : "DEADLY";
  return { monsterCount, experience, adjustedExperience: experience, multiplier: null, thresholds: { EASY: low, MEDIUM: moderate, HARD: high, DEADLY: null }, rating };
}

/** Experience a character needs for each level (index 0 = level 1), the same in 2014 and 2024. */
export const LEVEL_EXPERIENCE: readonly number[] = [
  0, 300, 900, 2_700, 6_500, 14_000, 23_000, 34_000, 48_000, 64_000, 85_000, 100_000, 120_000, 140_000, 165_000, 195_000, 225_000, 265_000, 305_000,
  355_000,
];

/** The proficiency bonus of a character level: +2, one more every four levels. */
export const proficiencyBonusOf = (level: number) => 2 + Math.floor(levelIndexOf(level) / 4);

/** The level reached with this much experience, and how much more the next one needs (null at 20). */
export function levelOf(experience: number): { level: number; toNext: number | null } {
  const xp = Math.max(Math.trunc(experience), 0);
  const level = LEVEL_EXPERIENCE.filter((threshold) => xp >= threshold).length;
  const next = LEVEL_EXPERIENCE[level];
  return { level, toNext: next === undefined ? null : next - xp };
}

/** Point buy: every ability starts at 8, 27 points buy scores up to 15. */
export const POINT_BUY = { budget: 27, minimum: 8, maximum: 15 } as const;
const POINT_COSTS: Readonly<Record<number, number>> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };

/** What a score costs in point buy. */
export const pointCostOf = (score: number) => POINT_COSTS[score] ?? 0;

/** The standard array, highest first. */
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

/** The modifier of an ability score: the score minus 10, halved and rounded down. */
export const abilityModifierOf = (score: number) => Math.floor((score - 10) / 2);
