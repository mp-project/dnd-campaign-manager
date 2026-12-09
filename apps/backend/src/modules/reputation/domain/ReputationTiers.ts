import { REPUTATION_POINTS_MAX, REPUTATION_POINTS_MIN } from "#src/modules/reputation/domain/entities/ReputationTable";

/** How a subject stands to the group, by points (lower bound included), lowest first. */
const REPUTATION_TIERS = [
  { tier: "HOSTILE", min: -100 },
  { tier: "SUSPICIOUS", min: -59 },
  { tier: "NEUTRAL", min: -19 },
  { tier: "RESPECTED", min: 20 },
  { tier: "ALLIED", min: 60 },
] as const;

export const REPUTATION_TIER_NAMES = REPUTATION_TIERS.map(({ tier }) => tier) as [
  (typeof REPUTATION_TIERS)[number]["tier"],
  ...(typeof REPUTATION_TIERS)[number]["tier"][],
];

export type ReputationTier = (typeof REPUTATION_TIERS)[number]["tier"];

export function tierOf(points: number): ReputationTier {
  return [...REPUTATION_TIERS].reverse().find(({ min }) => points >= min)?.tier ?? "HOSTILE";
}

/** Points kept within the limits. */
export function clampPoints(points: number): number {
  return Math.max(REPUTATION_POINTS_MIN, Math.min(REPUTATION_POINTS_MAX, points));
}

/** The kinds of content the group can have a reputation with; places only of the kinds below. */
export const REPUTATION_SUBJECT_TYPES = ["FACTION", "NPC", "LOCATION"] as const;

export type ReputationSubjectType = (typeof REPUTATION_SUBJECT_TYPES)[number];

/** Places the group can have a reputation with: worlds, regions, settlements and their districts (no caves, sites, buildings or rooms). */
export const REPUTATION_LOCATION_TYPES = ["WORLD", "REGION", "CITY", "VILLAGE", "DISTRICT"] as const;
