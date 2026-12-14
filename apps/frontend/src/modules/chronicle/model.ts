import type { IconName } from "@/components/base/iconNames";

import type { ChronicleEntry, ChronicleKind } from "./api";

/** The kinds in the order the filters name them, with their sign. */
export const CHRONICLE_KINDS: readonly { kind: ChronicleKind; icon: IconName }[] = [
  { kind: "STORY", icon: "nav-storylines" },
  { kind: "NPC", icon: "nav-personen" },
  { kind: "LOCATION", icon: "nav-orte" },
  { kind: "ITEM", icon: "nav-gegenstaende" },
  { kind: "QUEST", icon: "nav-quests" },
  { kind: "COMBAT", icon: "ui-swords" },
  { kind: "REWARD", icon: "ui-trophy" },
  { kind: "REPUTATION", icon: "ui-scale" },
  { kind: "NOTE", icon: "nav-notizen" },
  { kind: "CHARACTER", icon: "ui-heart" },
  { kind: "OTHER", icon: "ui-list" },
];

/** Character values (damage, healing, rests …) are many: the chronicle leaves them out unless asked. */
export const KINDS_SHOWN_BY_DEFAULT: readonly ChronicleKind[] = CHRONICLE_KINDS.map((entry) => entry.kind).filter(
  (kind) => kind !== "CHARACTER",
);

export const kindIcon = (kind: ChronicleKind): IconName => CHRONICLE_KINDS.find((entry) => entry.kind === kind)?.icon ?? "ui-list";

/** Upper bound of a written entry (as the API). */
export const CHRONICLE_TEXT_MAX = 4000;

/** Entries of one session in a row (or of the time between sessions), in the order they came. */
export type ChronicleGroup = { key: string; sessionId: string | null; entries: ChronicleEntry[] };

/** Groups entries (newest first) by session as they follow each other. */
export function groupBySession(entries: readonly ChronicleEntry[]): ChronicleGroup[] {
  const groups: ChronicleGroup[] = [];
  for (const entry of entries) {
    const last = groups.at(-1);
    if (last && last.sessionId === entry.sessionId) {
      last.entries.push(entry);
    } else {
      groups.push({ key: `${entry.sessionId ?? "none"}:${entry.id}`, sessionId: entry.sessionId, entries: [entry] });
    }
  }
  return groups;
}

/** An open thread not yet resolved. */
export const isOpenThread = (entry: ChronicleEntry) => entry.openThread && !entry.resolvedAt;
