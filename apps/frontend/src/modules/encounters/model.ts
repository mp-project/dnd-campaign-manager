import type { BadgeTone } from "@/components/base/types";
import type { IconName } from "@/components/base/iconNames";
import { foldText } from "@/core/search/settledTerm";
import type { Visibility } from "@/core/ui/visibility";

import type {
  EncounterAlignment,
  EncounterDifficulty,
  EncounterDifficultyLevel,
  EncounterListItem,
  EncounterOutcome,
  EncounterRating,
  EncounterRef,
  EncounterSide,
  EncounterState,
  EncounterTrigger,
  EncounterType,
} from "./api";

/** Kinds of encounters (also the sort order "Art"). */
export const ENCOUNTER_TYPES = ["COMBAT", "SOCIAL", "PUZZLE", "EXPLORATION", "EVENT", "MIXED"] as const satisfies readonly EncounterType[];

export const ENCOUNTER_TYPE_LOOK: Record<EncounterType, { tone: BadgeTone; icon: IconName }> = {
  COMBAT: { tone: "rose", icon: "ui-swords" },
  SOCIAL: { tone: "blue", icon: "ui-users" },
  PUZZLE: { tone: "violet", icon: "orig-buch" },
  EXPLORATION: { tone: "green", icon: "ui-compass" },
  EVENT: { tone: "gold", icon: "ui-sparkle" },
  MIXED: { tone: "sand", icon: "orig-schwerter" },
};

/** Where an encounter stands in the game, in the order it usually goes. */
export const ENCOUNTER_STATES = ["PLANNED", "ACTIVE", "COMPLETED", "DISCARDED"] as const satisfies readonly EncounterState[];

const ENCOUNTER_OUTCOMES = ["VICTORY", "DEFEAT", "ESCAPE", "OTHER"] as const satisfies readonly EncounterOutcome[];

const ENCOUNTER_STATE_LOOK: Record<EncounterState, { tone: BadgeTone; icon: IconName }> = {
  PLANNED: { tone: "neutral", icon: "ui-clock" },
  ACTIVE: { tone: "burgundy", icon: "ui-play" },
  COMPLETED: { tone: "ok", icon: "ui-check-circle" },
  DISCARDED: { tone: "neutral", icon: "ui-minus" },
};

const ENCOUNTER_OUTCOME_LOOK: Record<EncounterOutcome, { tone: BadgeTone; icon: IconName }> = {
  VICTORY: { tone: "ok", icon: "ui-trophy" },
  DEFEAT: { tone: "danger", icon: "orig-totenkopf" },
  ESCAPE: { tone: "warn", icon: "ui-move" },
  OTHER: { tone: "neutral", icon: "ui-flag" },
};

/** One state an encounter can be moved to: a state, and for `COMPLETED` its outcome. */
export type StateTarget = { state: EncounterState; outcome: EncounterOutcome | null };

/** Every state with each outcome of a completed encounter, in the order they usually go. */
const STATE_TARGETS: readonly StateTarget[] = [
  { state: "PLANNED", outcome: null },
  { state: "ACTIVE", outcome: null },
  ...ENCOUNTER_OUTCOMES.map((outcome) => ({ state: "COMPLETED" as const, outcome })),
  { state: "DISCARDED", outcome: null },
];

/** Where the encounter can be moved from where it stands (every other state or outcome). */
export function stateTargetsOf(encounter: { state: EncounterState; outcome: EncounterOutcome | null }): StateTarget[] {
  return STATE_TARGETS.filter((target) => target.state !== encounter.state || target.outcome !== encounter.outcome);
}

/** Badge of where an encounter stands: a completed one shows its outcome. */
export function stateLookOf(encounter: { state: EncounterState; outcome: EncounterOutcome | null }): { tone: BadgeTone; icon: IconName } {
  return encounter.state === "COMPLETED" && encounter.outcome ? ENCOUNTER_OUTCOME_LOOK[encounter.outcome] : ENCOUNTER_STATE_LOOK[encounter.state];
}

/** How hard, from trivial (only the 2014 method) to deadly (2024: beyond high). */
export const ENCOUNTER_RATINGS = ["TRIVIAL", "EASY", "MEDIUM", "HARD", "DEADLY"] as const satisfies readonly EncounterRating[];

export const ENCOUNTER_RATING_TONE: Record<EncounterRating, BadgeTone> = {
  TRIVIAL: "neutral",
  EASY: "green",
  MEDIUM: "gold",
  HARD: "rose",
  DEADLY: "danger",
};

export const ENCOUNTER_SIDES = ["ENEMY", "ALLY", "NEUTRAL"] as const satisfies readonly EncounterSide[];

/** What the game master can set as the difficulty instead of the computed one. */
export const ENCOUNTER_DIFFICULTY_LEVELS = ["EASY", "MEDIUM", "HARD", "DEADLY"] as const satisfies readonly EncounterDifficultyLevel[];

/** When the encounter happens (structured conditions come with storylines). */
export const ENCOUNTER_TRIGGERS = ["ON_ENTER_LOCATION", "TIME_OF_DAY", "MANUAL", "QUEST_CONDITION"] as const satisfies readonly EncounterTrigger[];

export const ENCOUNTER_ALIGNMENTS = ["GOOD", "NEUTRAL", "EVIL"] as const satisfies readonly EncounterAlignment[];

/** A named asset of the answer by id (the answer names only what the reader reads). */
export function refOf(references: readonly EncounterRef[], assetId: string | null | undefined): EncounterRef | null {
  return assetId ? (references.find((ref) => ref.assetId === assetId) ?? null) : null;
}

/** The difficulty of a row for the full view: the override or the rating; null for players and without monsters. */
export function difficultyOf(encounter: EncounterListItem): EncounterRating | null {
  return encounter.view === "FULL" ? encounter.difficulty.difficulty : null;
}

/** How many opponents the encounter has (monsters times their number); 0 for players. */
export function opponentCount(encounter: EncounterListItem): number {
  return encounter.view === "FULL" ? encounter.monsters.reduce((sum, monster) => sum + monster.count, 0) : 0;
}

/** What the list is narrowed to: the search term (folded) and the chosen values per filter. */
export interface EncounterCriteria {
  needle: string;
  types: readonly string[];
  /** States, a completed one also by its outcome (`COMPLETED:VICTORY`). */
  states: readonly string[];
  difficulties: readonly string[];
  locations: readonly string[];
  visibility: readonly string[];
  /** Who sees an encounter (its share); null while unknown, then the visibility filter matches nothing. */
  visibilityOf: (encounter: EncounterListItem) => Visibility | null;
}

export function encounterMatches(encounter: EncounterListItem, criteria: EncounterCriteria): boolean {
  const location = refOf(encounter.references, encounter.locationAssetId);
  const texts = [encounter.name, encounter.summary ?? "", location?.name ?? ""];
  const difficulty = difficultyOf(encounter);
  const visibility = criteria.visibility.length ? criteria.visibilityOf(encounter) : null;
  return (
    (!criteria.needle || texts.some((text) => foldText(text).includes(criteria.needle))) &&
    (!criteria.types.length || criteria.types.includes(encounter.type)) &&
    (!criteria.states.length || criteria.states.includes(encounter.state)) &&
    (!criteria.difficulties.length || (difficulty !== null && criteria.difficulties.includes(difficulty))) &&
    (!criteria.locations.length || (location !== null && criteria.locations.includes(location.assetId))) &&
    (!criteria.visibility.length || (visibility !== null && criteria.visibility.includes(visibility)))
  );
}

const byName = (left: EncounterListItem, right: EncounterListItem) => left.name.localeCompare(right.name);

const ratingIndex = (encounter: EncounterListItem) => {
  const difficulty = difficultyOf(encounter);
  return difficulty === null ? ENCOUNTER_RATINGS.length : ENCOUNTER_RATINGS.indexOf(difficulty);
};

/**
 * Order of the list: by name, difficulty (hardest first, none last), state (as it goes) or last
 * changed first; ties by name.
 */
export function compareEncounters(sort: string): (left: EncounterListItem, right: EncounterListItem) => number {
  if (sort === "difficulty") {
    return (left, right) => {
      const a = ratingIndex(left);
      const b = ratingIndex(right);
      const known = ENCOUNTER_RATINGS.length;
      // Without a difficulty last; otherwise the hardest first.
      return (a === known ? 1 : 0) - (b === known ? 1 : 0) || b - a || byName(left, right);
    };
  }
  if (sort === "state") {
    return (left, right) => ENCOUNTER_STATES.indexOf(left.state) - ENCOUNTER_STATES.indexOf(right.state) || byName(left, right);
  }
  if (sort === "updated") return (left, right) => right.updatedAt.localeCompare(left.updatedAt) || byName(left, right);
  return byName;
}

/** One stretch of the difficulty scale: the experience from which on the encounter is that hard. */
export type DifficultyZone = { rating: EncounterRating; from: number; to: number };

/**
 * The difficulty as a scale for the meter, in experience: the zones of the method between the
 * group's thresholds (2014: trivial below easy, deadly from deadly on; 2024: low up to its budget,
 * beyond high is deadly), the end of the scale and where the monsters stand (2014 adjusted).
 */
export function difficultyScale(difficulty: EncounterDifficulty): { zones: DifficultyZone[]; max: number; value: number } {
  const { EASY, MEDIUM, HARD, DEADLY } = difficulty.thresholds;
  const value = difficulty.adjustedExperience;
  const last = difficulty.method === "DMG_2014" && DEADLY !== null ? DEADLY : HARD;
  const max = Math.max(Math.round(last * 1.25), Math.round(value * 1.05), 1);
  const zones: DifficultyZone[] =
    difficulty.method === "DMG_2014" && DEADLY !== null
      ? [
          { rating: "TRIVIAL", from: 0, to: EASY },
          { rating: "EASY", from: EASY, to: MEDIUM },
          { rating: "MEDIUM", from: MEDIUM, to: HARD },
          { rating: "HARD", from: HARD, to: DEADLY },
          { rating: "DEADLY", from: DEADLY, to: max },
        ]
      : [
          { rating: "EASY", from: 0, to: EASY },
          { rating: "MEDIUM", from: EASY, to: MEDIUM },
          { rating: "HARD", from: MEDIUM, to: HARD },
          { rating: "DEADLY", from: HARD, to: max },
        ];
  return { zones, max, value };
}

/** Grid presets of the planner: cells across the picture's width (fine = small cells over a large area). */
export const GRID_PRESETS = [
  { id: "fine", cells: 32 },
  { id: "medium", cells: 24 },
  { id: "coarse", cells: 18 },
] as const;

/** One cell of the grid is always 5 feet. */
export const CELL_FEET = 5;

/**
 * The whole cells of a grid over a picture of the given shape (width / height): across and down
 * after the offsets (fractions of a cell); a cell cut off by at most 3 % at the edge still counts.
 */
export function gridCells(map: { cellsAcross: number; offsetX: number; offsetY: number }, ratio: number): { columns: number; rows: number } {
  const down = map.cellsAcross / ratio;
  return {
    columns: Math.max(0, Math.floor(map.cellsAcross - map.offsetX + 0.03)),
    rows: Math.max(0, Math.floor(down - map.offsetY + 0.03)),
  };
}
