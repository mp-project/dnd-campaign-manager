import type { BadgeTone } from "@/components/base/types";

import { foldText } from "@/core/search/settledTerm";
import type { Visibility } from "@/core/ui/visibility";

import type { FactionListItem, FactionMemberRole, FactionRelationshipKind, FactionState, FactionType } from "./api";

/** Kinds of factions with their badge tone. */
export const FACTION_TYPES = ["GUARD", "ORDER", "GUILD", "UNDERGROUND", "REALM", "LEAGUE"] as const satisfies readonly FactionType[];

export const FACTION_TYPE_TONE: Record<FactionType, BadgeTone> = {
  GUARD: "blue",
  ORDER: "gold",
  GUILD: "sand",
  UNDERGROUND: "rose",
  REALM: "violet",
  LEAGUE: "green",
};

/** How the faction stands in the game world; an active one needs no badge. */
export const FACTION_STATES = ["ACTIVE", "WEAKENED", "DISSOLVED"] as const satisfies readonly FactionState[];

export const FACTION_STATE_TONE: Record<FactionState, BadgeTone> = {
  ACTIVE: "ok",
  WEAKENED: "warn",
  DISSOLVED: "neutral",
};

/** Roles of a member; leadership is only this (several leaders allowed). */
export const FACTION_MEMBER_ROLES = ["MEMBER", "LEADER"] as const satisfies readonly FactionMemberRole[];

/** Kinds of relationships between factions, from close to hostile (also the editor's order). */
export const FACTION_RELATIONSHIP_KINDS = [
  "ALLIED",
  "TRADE_PARTNER",
  "NEUTRAL",
  "RIVAL",
  "HOSTILE",
] as const satisfies readonly FactionRelationshipKind[];

export const FACTION_RELATIONSHIP_TONE: Record<FactionRelationshipKind, BadgeTone> = {
  ALLIED: "ok",
  TRADE_PARTNER: "blue",
  NEUTRAL: "neutral",
  RIVAL: "warn",
  HOSTILE: "danger",
};

/** A relationship reads the same from both factions: one sentence per kind. */
export const relationshipKey = (kind: FactionRelationshipKind) => `factions.relationshipLines.${kind}` as const;

/** Relationships from close to hostile, then by the other faction's name. */
export function orderRelationships<T extends { kind: FactionRelationshipKind; faction: { name: string } }>(relations: readonly T[]): T[] {
  const rank = (relation: T) => FACTION_RELATIONSHIP_KINDS.indexOf(relation.kind);
  return [...relations].sort((left, right) => rank(left) - rank(right) || left.faction.name.localeCompare(right.faction.name));
}

/** What the list is narrowed to: the search term (folded) and the chosen values per filter. */
export interface FactionCriteria {
  needle: string;
  types: readonly string[];
  states: readonly string[];
  seats: readonly string[];
  visibility: readonly string[];
  /** Who sees a faction (its share); null while unknown, then the visibility filter matches nothing. */
  visibilityOf: (faction: FactionListItem) => Visibility | null;
}

/** Whether a faction fits search and filters; the state only exists in the full view. */
export function factionMatches(faction: FactionListItem, criteria: FactionCriteria): boolean {
  const texts = [faction.name, faction.epithet ?? "", faction.summary ?? "", ...faction.leaders.map((leader) => leader.name)];
  const visibility = criteria.visibility.length ? criteria.visibilityOf(faction) : null;
  return (
    (!criteria.needle || texts.some((text) => foldText(text).includes(criteria.needle))) &&
    (!criteria.types.length || criteria.types.includes(faction.type)) &&
    (!criteria.states.length || (faction.view === "FULL" && criteria.states.includes(faction.state))) &&
    (!criteria.seats.length || (faction.seat !== null && criteria.seats.includes(faction.seat.assetId))) &&
    (!criteria.visibility.length || (visibility !== null && criteria.visibility.includes(visibility)))
  );
}

const byName = (left: FactionListItem, right: FactionListItem) => left.name.localeCompare(right.name);

/** Order of the list: by name, by known members (most first) or last changed first; ties by name. */
export function compareFactions(sort: string): (left: FactionListItem, right: FactionListItem) => number {
  if (sort === "members") return (left, right) => right.memberCount - left.memberCount || byName(left, right);
  if (sort === "updated") return (left, right) => right.updatedAt.localeCompare(left.updatedAt) || byName(left, right);
  return byName;
}
