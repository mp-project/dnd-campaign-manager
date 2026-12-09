import type { BadgeTone } from "@/components/base/types";

import { foldText } from "@/core/search/settledTerm";
import type { Visibility } from "@/core/ui/visibility";

import type { ChallengeRating, MonsterHabitat, MonsterKnowledge, MonsterListItem, RevealedSection } from "./api";

export const MONSTER_HABITATS = [
  "ARCTIC",
  "COASTAL",
  "DESERT",
  "FOREST",
  "GRASSLAND",
  "HILL",
  "MOUNTAIN",
  "SWAMP",
  "UNDERDARK",
  "UNDERWATER",
  "URBAN",
  "PLANAR",
] as const satisfies readonly MonsterHabitat[];

/** How much players know of a shared monster, from little to everything revealed. */
export const MONSTER_KNOWLEDGE_LEVELS = ["APPEARANCE", "KNOWN", "FULL"] as const satisfies readonly MonsterKnowledge[];

export const MONSTER_KNOWLEDGE_TONE: Record<MonsterKnowledge, BadgeTone> = {
  APPEARANCE: "neutral",
  KNOWN: "blue",
  FULL: "gold",
};

/** Areas of the stat block players read at full knowledge, in the stat block's order. */
export const REVEALED_SECTIONS = ["ARMOR_CLASS", "DEFENSES", "SPEEDS_SENSES", "TRAITS", "ACTIONS"] as const satisfies readonly RevealedSection[];

/** Creature types with their badge tone. */
export const CREATURE_TYPE_TONE: Record<string, BadgeTone> = {
  ABERRATION: "violet",
  BEAST: "green",
  CELESTIAL: "gold",
  CONSTRUCT: "neutral",
  DRAGON: "rose",
  ELEMENTAL: "blue",
  FEY: "green",
  FIEND: "danger",
  GIANT: "sand",
  HUMANOID: "sand",
  MONSTROSITY: "rose",
  OOZE: "green",
  PLANT: "green",
  UNDEAD: "violet",
};

/** A challenge rating as a number (`1/4` → 0.25), for order and ranges. */
export function challengeValue(rating: ChallengeRating | string): number {
  const [numerator, denominator] = rating.split("/").map(Number);
  return denominator ? (numerator ?? 0) / denominator : (numerator ?? 0);
}

/** Ranges of the challenge rating filter, as `from-to` (inclusive). */
export const CHALLENGE_RANGES = ["0-1", "2-4", "5-10", "11-16", "17-30"] as const;

const inRange = (rating: string, range: string) => {
  const [from, to] = range.split("-").map(Number);
  const value = challengeValue(rating);
  return value >= (from ?? 0) && value <= (to ?? 30);
};

/** What the list is narrowed to: the search term (folded) and the chosen values per filter. */
export interface MonsterCriteria {
  needle: string;
  types: readonly string[];
  challenge: readonly string[];
  habitats: readonly string[];
  knowledge: readonly string[];
  visibility: readonly string[];
  /** Who sees a monster (its share); null while unknown, then the visibility filter matches nothing. */
  visibilityOf: (monster: MonsterListItem) => Visibility | null;
}

/** Whether a monster fits search and filters; what players don't know never matches a filter on it. */
export function monsterMatches(monster: MonsterListItem, criteria: MonsterCriteria): boolean {
  const texts = [monster.name, monster.epithet ?? "", monster.summary ?? ""];
  const visibility = criteria.visibility.length ? criteria.visibilityOf(monster) : null;
  const rating = monster.challengeRating;
  const habitats = monster.habitats ?? [];
  return (
    (!criteria.needle || texts.some((text) => foldText(text).includes(criteria.needle))) &&
    (!criteria.types.length || criteria.types.includes(monster.creatureType)) &&
    (!criteria.challenge.length || (rating !== null && criteria.challenge.some((range) => inRange(rating, range)))) &&
    (!criteria.habitats.length || habitats.some((habitat) => criteria.habitats.includes(habitat))) &&
    (!criteria.knowledge.length || criteria.knowledge.includes(monster.knowledge)) &&
    (!criteria.visibility.length || (visibility !== null && criteria.visibility.includes(visibility)))
  );
}

const byName = (left: MonsterListItem, right: MonsterListItem) => left.name.localeCompare(right.name);
const ratingOf = (monster: MonsterListItem) => (monster.challengeRating === null ? -1 : challengeValue(monster.challengeRating));

/** Order of the list: by name, by challenge rating (highest first) or last changed first; ties by name. */
export function compareMonsters(sort: string): (left: MonsterListItem, right: MonsterListItem) => number {
  if (sort === "challenge") return (left, right) => ratingOf(right) - ratingOf(left) || byName(left, right);
  if (sort === "updated") return (left, right) => right.updatedAt.localeCompare(left.updatedAt) || byName(left, right);
  return byName;
}
