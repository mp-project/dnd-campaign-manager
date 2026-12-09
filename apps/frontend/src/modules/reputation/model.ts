import type { BadgeTone } from "@/components/base/types";
import type { IconName } from "@/components/base/iconNames";

import type { ReputationSubject, ReputationTier } from "./api";

/** How a subject stands to the group, by points (lower bound included), lowest first; as the API's. */
export const REPUTATION_TIERS: readonly { tier: ReputationTier; min: number; tone: BadgeTone; icon: IconName }[] = [
  { tier: "HOSTILE", min: -100, tone: "danger", icon: "orig-totenkopf" },
  { tier: "SUSPICIOUS", min: -59, tone: "warn", icon: "ui-eye-off" },
  { tier: "NEUTRAL", min: -19, tone: "neutral", icon: "ui-scale" },
  { tier: "RESPECTED", min: 20, tone: "ok", icon: "ui-check-circle" },
  { tier: "ALLIED", min: 60, tone: "gold", icon: "ui-star" },
];

export const REPUTATION_MIN = -100;
export const REPUTATION_MAX = 100;

export function tierOf(points: number) {
  return [...REPUTATION_TIERS].reverse().find(({ min }) => points >= min) ?? REPUTATION_TIERS[0]!;
}

/** Points kept within the limits. */
export function clampPoints(points: number): number {
  return Math.max(REPUTATION_MIN, Math.min(REPUTATION_MAX, points));
}


/** Places the group can have a reputation with, as the API's. */
export const REPUTATION_LOCATION_TYPES = ["WORLD", "REGION", "CITY", "VILLAGE", "DISTRICT"] as const;

export const SUBJECT_TYPES = ["FACTION", "NPC", "LOCATION"] as const satisfies readonly ReputationSubject["type"][];

export const SUBJECT_ICONS: Record<ReputationSubject["type"], IconName> = {
  FACTION: "nav-fraktionen",
  NPC: "nav-personen",
  LOCATION: "nav-orte",
};

/** A number with its sign ("+5", "−10", "±0"). */
export function signed(value: number): string {
  return `${value > 0 ? "+" : value < 0 ? "−" : "±"}${Math.abs(value)}`;
}

/** A whole number typed with an optional sign ("+5", "-10", "−3"); null when it isn't one. */
export function parseSigned(text: string): number | null {
  const value = text.trim().replace("\u2212", "-");
  return /^[+-]?\d+$/.test(value) ? Number(value) : null;
}
