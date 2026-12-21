import type { BadgeTone } from "@/components/base/types";
import type { IconName } from "@/components/base/iconNames";
import { foldText } from "@/core/search/settledTerm";
import type { Visibility } from "@/core/ui/visibility";

import type { QuestItemRole, QuestListItem, QuestRef, QuestState, QuestType } from "./api";

/** Kinds of quests, by weight (also the sort order "Art"). */
export const QUEST_TYPES = ["MAIN", "WORLD", "SIDE"] as const satisfies readonly QuestType[];

export const QUEST_TYPE_TONE: Record<QuestType, BadgeTone> = {
  MAIN: "rose",
  WORLD: "gold",
  SIDE: "sand",
};

/** Where a quest stands in the game, in the order it usually goes. */
export const QUEST_STATES = ["PLANNED", "OFFERED", "ACCEPTED", "COMPLETED", "FAILED"] as const satisfies readonly QuestState[];

export const QUEST_STATE_LOOK: Record<QuestState, { tone: BadgeTone; icon: IconName }> = {
  PLANNED: { tone: "neutral", icon: "ui-clock" },
  OFFERED: { tone: "burgundy", icon: "nav-quests" },
  ACCEPTED: { tone: "blue", icon: "ui-target" },
  COMPLETED: { tone: "ok", icon: "ui-check-circle" },
  FAILED: { tone: "danger", icon: "ui-alert" },
};

/** The two outcomes: reaching one books the reputation named for it. */
const isFinished = (state: QuestState) => state === "COMPLETED" || state === "FAILED";

export const QUEST_ITEM_ROLES = ["NEEDED", "FOUND", "HANDED_IN"] as const satisfies readonly QuestItemRole[];

/** A named asset of the answer by id (the answer names only what the reader reads). */
export function refOf(references: readonly QuestRef[], assetId: string | null | undefined): QuestRef | null {
  return assetId ? (references.find((ref) => ref.assetId === assetId) ?? null) : null;
}

/** Whether a further run is possible: repeatable, finished and below its number of runs. */
export function canRunAgain(quest: { repeatable: boolean; state: QuestState; run: number; maxRuns: number | null }): boolean {
  return quest.repeatable && isFinished(quest.state) && (quest.maxRuns === null || quest.run < quest.maxRuns);
}

/** What the list is narrowed to: the search term (folded) and the chosen values per filter. */
export interface QuestCriteria {
  needle: string;
  types: readonly string[];
  states: readonly string[];
  givers: readonly string[];
  repeat: readonly string[];
  visibility: readonly string[];
  /** Who sees a quest (its share); null while unknown, then the visibility filter matches nothing. */
  visibilityOf: (quest: QuestListItem) => Visibility | null;
}

export function questMatches(quest: QuestListItem, criteria: QuestCriteria): boolean {
  const giver = refOf(quest.references, quest.giverAssetId);
  const texts = [quest.name, quest.summary ?? "", giver?.name ?? ""];
  const visibility = criteria.visibility.length ? criteria.visibilityOf(quest) : null;
  return (
    (!criteria.needle || texts.some((text) => foldText(text).includes(criteria.needle))) &&
    (!criteria.types.length || criteria.types.includes(quest.type)) &&
    (!criteria.states.length || criteria.states.includes(quest.state)) &&
    (!criteria.givers.length || (giver !== null && criteria.givers.includes(giver.assetId))) &&
    (!criteria.repeat.length || criteria.repeat.includes(quest.repeatable ? "repeatable" : "once")) &&
    (!criteria.visibility.length || (visibility !== null && criteria.visibility.includes(visibility)))
  );
}

const byName = (left: QuestListItem, right: QuestListItem) => left.name.localeCompare(right.name);

/** Order of the list: by name, kind (main first), state (as it goes) or last changed first; ties by name. */
export function compareQuests(sort: string): (left: QuestListItem, right: QuestListItem) => number {
  if (sort === "type") return (left, right) => QUEST_TYPES.indexOf(left.type) - QUEST_TYPES.indexOf(right.type) || byName(left, right);
  if (sort === "state") return (left, right) => QUEST_STATES.indexOf(left.state) - QUEST_STATES.indexOf(right.state) || byName(left, right);
  if (sort === "updated") return (left, right) => right.updatedAt.localeCompare(left.updatedAt) || byName(left, right);
  return byName;
}
