/** The highest level a character reaches. */
const MAX_CHARACTER_LEVEL = 20;

export type LevelThreshold = { level: number; experience: number | null };

export type LevelProgress = {
  mode: "XP" | "MILESTONE";
  experience: number;
  /** The character's level now (its classes' levels added up). */
  level: number;
  /** The level it may reach now: by its experience, or the milestone the game master released. */
  availableLevel: number;
  /** Experience the next level needs (XP only; null at the top or when the ruleset names none). */
  nextLevelAt: number | null;
  canLevelUp: boolean;
  /** Whether hit points of a new level may be rolled in this campaign. */
  rollHitPoints: boolean;
};

/**
 * How far a character may advance. With experience points the level follows the ruleset's table
 * (a level without a threshold is never reached by experience); with milestones it is the level the
 * game master released. A character never loses a level it has: the available level is at least
 * its own.
 */
export function levelProgressOf(input: {
  mode: "XP" | "MILESTONE";
  rollHitPoints: boolean;
  experience: number;
  milestoneLevel: number | null;
  level: number;
  thresholds: readonly LevelThreshold[];
}): LevelProgress {
  const thresholdOf = (level: number) => (level <= 1 ? 0 : (input.thresholds.find((row) => row.level === level)?.experience ?? null));

  let byExperience = 1;
  for (let level = 2; level <= MAX_CHARACTER_LEVEL; level += 1) {
    const needed = thresholdOf(level);
    if (needed === null || input.experience < needed) break;
    byExperience = level;
  }

  const reached = input.mode === "XP" ? byExperience : (input.milestoneLevel ?? 1);
  const availableLevel = Math.min(MAX_CHARACTER_LEVEL, Math.max(input.level, reached));
  const nextLevelAt = input.mode === "XP" && input.level < MAX_CHARACTER_LEVEL ? thresholdOf(Math.max(input.level, 1) + 1) : null;

  return {
    mode: input.mode,
    experience: input.experience,
    level: input.level,
    availableLevel,
    nextLevelAt,
    canLevelUp: input.level < availableLevel,
    rollHitPoints: input.rollHitPoints,
  };
}

type ClassLevelRow = { key: string; level: number; hitPointRolls: readonly number[] };

/**
 * The one class row a level-up raises: the classes after it are those before with exactly one row
 * a level higher (or a new row at level 1), nothing else moved or taken away. Null otherwise.
 */
export function grownClassOf(before: readonly ClassLevelRow[], after: readonly ClassLevelRow[]): { key: string; index: number; level: number } | null {
  if (after.length < before.length || after.length > before.length + 1) return null;
  // The classes keep their order (the first stays the starting class); a new one comes last.
  if (before.some((row, index) => after[index]?.key !== row.key)) return null;

  const grown = after.flatMap((row, index) => {
    const previous = before.find((other) => other.key === row.key)?.level ?? 0;
    return row.level === previous ? [] : row.level === previous + 1 ? [{ key: row.key, index, level: row.level }] : [null];
  });

  return grown.length === 1 && grown[0] ? grown[0] : null;
}

/**
 * The rolls of a class row with the hit points of its new level put in place: rolls stand for the
 * row's levels without the starting class's first, in order, so levels that never stored one take
 * the fixed value first. The starting class's first level stores nothing.
 */
export function rollsWithNewLevel(row: ClassLevelRow, input: { startingRow: boolean; fixed: number; gained: number }): number[] {
  const slots = input.startingRow ? row.level - 2 : row.level - 1;
  if (slots < 0) return [...row.hitPointRolls];

  const rolls = row.hitPointRolls.slice(0, slots);
  while (rolls.length < slots) rolls.push(input.fixed);
  rolls.push(input.gained);
  return rolls;
}
