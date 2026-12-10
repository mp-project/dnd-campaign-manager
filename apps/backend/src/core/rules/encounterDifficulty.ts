/**
 * How hard an encounter is for a group, from the experience of its monsters (pure functions, no
 * database). Two methods by the edition of the campaign's ruleset:
 *
 * - `DMG_2014` (rulesets before 2024): the monsters' experience times a multiplier for their number
 *   (one step up for groups below three characters, one down from six), compared with the group's
 *   thresholds easy, medium, hard and deadly; below easy it is trivial.
 * - `DMG_2024`: the plain experience compared with the group's budgets low, moderate and high; an
 *   encounter takes the lowest difficulty whose budget it fits, above high it is beyond it.
 *
 * One scale for both, so a stored override means the same in either edition: `EASY` is 2024's low,
 * `MEDIUM` moderate, `HARD` high, `DEADLY` beyond high. The frontend names them per edition.
 */
export const ENCOUNTER_DIFFICULTIES = ["EASY", "MEDIUM", "HARD", "DEADLY"] as const;

/** What the computation can say; `TRIVIAL` only in the 2014 method. */
export const ENCOUNTER_RATINGS = ["TRIVIAL", ...ENCOUNTER_DIFFICULTIES] as const;
type EncounterRating = (typeof ENCOUNTER_RATINGS)[number];

export const ENCOUNTER_DIFFICULTY_METHODS = ["DMG_2014", "DMG_2024"] as const;
export type EncounterDifficultyMethod = (typeof ENCOUNTER_DIFFICULTY_METHODS)[number];

/** Edition year from which the 2024 budgets count. */
const BUDGET_EDITION_YEAR = 2024;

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

/** Experience budget per character by level (index 0 = level 1): low, moderate, high. */
const BUDGETS_2024: readonly (readonly [number, number, number])[] = [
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

/** 2014 multipliers in order; the number of monsters picks one, the group's size moves it a step. */
const MULTIPLIERS_2014 = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5] as const;

type EncounterParty = { size: number; level: number };

export type EncounterDifficultyResult = {
  method: EncounterDifficultyMethod;
  /** How many monsters (counted per creature). */
  monsterCount: number;
  /** The monsters' experience added up. */
  experience: number;
  /** What is compared: the experience times `multiplier` (2014), else the experience. */
  adjustedExperience: number;
  /** Only in the 2014 method. */
  multiplier: number | null;
  /** The group's thresholds (2014) or budgets (2024) for each difficulty; 2024 has no `DEADLY`. */
  thresholds: { EASY: number; MEDIUM: number; HARD: number; DEADLY: number | null };
  /** Null without monsters. */
  rating: EncounterRating | null;
};

/** The method a ruleset's edition year asks for (unknown editions count as 2024). */
export function difficultyMethodOf(editionYear: number | null): EncounterDifficultyMethod {
  return editionYear !== null && editionYear < BUDGET_EDITION_YEAR ? "DMG_2014" : "DMG_2024";
}

/**
 * How hard monsters (each with its experience and how many there are) are for the group.
 * Counts of 0 and below are left out.
 */
export function rateEncounter(
  method: EncounterDifficultyMethod,
  party: EncounterParty,
  monsters: readonly { experience: number; count: number }[],
): EncounterDifficultyResult {
  const counted = monsters.filter((monster) => monster.count > 0);
  const monsterCount = counted.reduce((sum, monster) => sum + monster.count, 0);
  const experience = counted.reduce((sum, monster) => sum + monster.experience * monster.count, 0);
  const levelIndex = Math.min(Math.max(Math.trunc(party.level), 1), 20) - 1;
  const size = Math.max(Math.trunc(party.size), 1);

  if (method === "DMG_2014") {
    const [easy, medium, hard, deadly] = (THRESHOLDS_2014[levelIndex] as readonly number[]).map((value) => value * size) as [
      number,
      number,
      number,
      number,
    ];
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

    return {
      method,
      monsterCount,
      experience,
      adjustedExperience,
      multiplier,
      thresholds: { EASY: easy, MEDIUM: medium, HARD: hard, DEADLY: deadly },
      rating,
    };
  }

  const [low, moderate, high] = (BUDGETS_2024[levelIndex] as readonly number[]).map((value) => value * size) as [
    number,
    number,
    number,
  ];
  const rating: EncounterRating | null =
    monsterCount === 0
      ? null
      : experience <= low
        ? "EASY"
        : experience <= moderate
          ? "MEDIUM"
          : experience <= high
            ? "HARD"
            : "DEADLY";

  return {
    method,
    monsterCount,
    experience,
    adjustedExperience: experience,
    multiplier: null,
    thresholds: { EASY: low, MEDIUM: moderate, HARD: high, DEADLY: null },
    rating,
  };
}

/** The 2014 multiplier for this many monsters, a step up for small groups and down for large ones. */
function multiplier2014(monsterCount: number, partySize: number): number {
  const base = monsterCount === 1 ? 1 : monsterCount === 2 ? 2 : monsterCount <= 6 ? 3 : monsterCount <= 10 ? 4 : monsterCount <= 14 ? 5 : 6;
  const step = partySize < 3 ? 1 : partySize >= 6 ? -1 : 0;

  return MULTIPLIERS_2014[Math.min(Math.max(base + step, 0), MULTIPLIERS_2014.length - 1)] as number;
}
