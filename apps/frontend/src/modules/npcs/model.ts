import type { AvatarTone, BadgeTone } from "@/components/base/types";
import type { IconName } from "@/components/base/iconNames";

import { foldText } from "@/core/search/settledTerm";
import type { Visibility } from "@/core/ui/visibility";

import type { NpcAttitude, NpcLifeStatus, NpcListItem, NpcRelationshipKind, NpcRole } from "./api";

/** Roles of a person in the story, with their badge tone and the colour of the initials. */
export const NPC_ROLES = ["ALLY", "AUTHORITY", "SCHOLAR", "MERCHANT", "MENTOR", "CRIMINAL", "NEUTRAL"] as const satisfies readonly NpcRole[];

export const NPC_ROLE_LOOK: Record<NpcRole, { tone: BadgeTone; avatar: AvatarTone }> = {
  ALLY: { tone: "green", avatar: "teal" },
  AUTHORITY: { tone: "blue", avatar: "blue" },
  SCHOLAR: { tone: "violet", avatar: "violet" },
  MERCHANT: { tone: "sand", avatar: "brown" },
  MENTOR: { tone: "gold", avatar: "gold" },
  CRIMINAL: { tone: "rose", avatar: "burgundy" },
  NEUTRAL: { tone: "neutral", avatar: "brown" },
};

/** Attitudes towards the group, from hostile to allied (also the sort order). */
export const NPC_ATTITUDES = ["HOSTILE", "SUSPICIOUS", "NEUTRAL", "FRIENDLY", "ALLIED"] as const satisfies readonly NpcAttitude[];

export const NPC_ATTITUDE_LOOK: Record<NpcAttitude, { icon: IconName; tone: BadgeTone }> = {
  HOSTILE: { icon: "ui-swords", tone: "rose" },
  SUSPICIOUS: { icon: "ui-eye", tone: "sand" },
  NEUTRAL: { icon: "ui-compass", tone: "neutral" },
  FRIENDLY: { icon: "ui-hand", tone: "green" },
  ALLIED: { icon: "ui-star", tone: "gold" },
};

export const NPC_LIFE_STATUSES = ["ALIVE", "DEAD", "MISSING", "UNKNOWN"] as const satisfies readonly NpcLifeStatus[];

export const NPC_LIFE_STATUS_TONE: Record<NpcLifeStatus, BadgeTone> = {
  ALIVE: "ok",
  DEAD: "danger",
  MISSING: "warn",
  UNKNOWN: "neutral",
};

/** Kinds of relationships between persons, as the editor offers them. */
export const NPC_RELATIONSHIP_KINDS = [
  "ALLY",
  "CONFIDANT",
  "FRIEND",
  "FAMILY",
  "BUSINESS_PARTNER",
  "SUBORDINATE",
  "RIVAL",
  "DISTRUSTS",
  "ENEMY",
] as const satisfies readonly NpcRelationshipKind[];

/** Up to two letters for a person without a picture: the first of the first and the last word. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? "") : "";
  return (first + last).toLocaleUpperCase();
}

/** The species a person names: the content's current name, else the free text. */
export const speciesNameOf = (npc: { species: { name: string } | null; speciesText: string | null }) =>
  npc.species?.name ?? npc.speciesText ?? null;

/** What the list is narrowed to: the search term (folded) and the chosen values per filter. */
export interface NpcCriteria {
  needle: string;
  roles: readonly string[];
  attitudes: readonly string[];
  lifeStatuses: readonly string[];
  locations: readonly string[];
  visibility: readonly string[];
  /** Who sees a person (its share); null while unknown, then the visibility filter matches nothing. */
  visibilityOf: (npc: NpcListItem) => Visibility | null;
}

/** Whether a person fits search and filters; attitude and life status only exist in the full view. */
export function npcMatches(npc: NpcListItem, criteria: NpcCriteria): boolean {
  const texts = [npc.name, npc.epithet ?? "", npc.summary ?? "", npc.roleLabel ?? "", speciesNameOf(npc) ?? ""];
  const visibility = criteria.visibility.length ? criteria.visibilityOf(npc) : null;
  return (
    (!criteria.needle || texts.some((text) => foldText(text).includes(criteria.needle))) &&
    (!criteria.roles.length || criteria.roles.includes(npc.role)) &&
    (!criteria.attitudes.length || (npc.view === "FULL" && criteria.attitudes.includes(npc.attitude))) &&
    (!criteria.lifeStatuses.length || (npc.view === "FULL" && criteria.lifeStatuses.includes(npc.lifeStatus))) &&
    (!criteria.locations.length || (npc.location !== null && criteria.locations.includes(npc.location.assetId))) &&
    (!criteria.visibility.length || (visibility !== null && criteria.visibility.includes(visibility)))
  );
}

const byName = (left: NpcListItem, right: NpcListItem) => left.name.localeCompare(right.name);
/** Hostile first; persons in the player view (no attitude) count as neutral. */
const attitudeRank = (npc: NpcListItem) => NPC_ATTITUDES.indexOf(npc.view === "FULL" ? npc.attitude : "NEUTRAL");

/** Order of the list: by name, by attitude (hostile first) or last changed first; ties by name. */
export function compareNpcs(sort: string): (left: NpcListItem, right: NpcListItem) => number {
  if (sort === "attitude") return (left, right) => attitudeRank(left) - attitudeRank(right) || byName(left, right);
  if (sort === "updated") return (left, right) => right.updatedAt.localeCompare(left.updatedAt) || byName(left, right);
  return byName;
}

/**
 * Relationships of a link read in its direction: the source stands in the relation to the target
 * (`SUBORDINATE`: the source is subordinate to the target, `DISTRUSTS`: the source distrusts it). The
 * other kinds read the same both ways. The message key words it from the shown person's side.
 */
export const relationshipKey = (relation: { kind: NpcRelationshipKind; direction: "OUT" | "IN" }) =>
  `npcs.relationshipLines.${relation.direction}.${relation.kind}` as const;

/** The person's own relationships first, then those of others to it; each part by name. */
export function orderRelationships<T extends { direction: "OUT" | "IN"; person: { name: string } }>(relations: readonly T[]): T[] {
  const rank = (relation: T) => (relation.direction === "OUT" ? 0 : 1);
  return [...relations].sort((left, right) => rank(left) - rank(right) || left.person.name.localeCompare(right.person.name));
}

/** Stands in for the other person's name in a relationship's sentence (`t(relationshipKey(…), { name: NAME_MARK })`). */
export const NAME_MARK = "\u0000";

/** The text before and after the name, so the name can be a link wherever the language puts it. */
export function aroundName(sentence: string): { before: string; after: string } {
  const [before = "", after = ""] = sentence.split(NAME_MARK);
  return { before, after };
}
