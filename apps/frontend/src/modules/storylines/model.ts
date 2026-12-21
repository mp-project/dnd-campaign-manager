import type { BadgeTone } from "@/components/base/types";
import type { IconName } from "@/components/base/iconNames";
import { foldText } from "@/core/search/settledTerm";

import type {
  StorylineAct,
  StorylineEndKind,
  StorylineListItem,
  StorylineSectionKind,
  StorylineSectionSummary,
  StorylineState,
  StorylineStepType,
  StorylineStructure,
} from "./api";

type Look = { tone: BadgeTone; icon: IconName };

export const STORYLINE_STRUCTURES = ["BRANCHING", "LINEAR"] as const satisfies readonly StorylineStructure[];
export const STORYLINE_STATES = ["PLANNED", "RUNNING", "COMPLETED", "ABANDONED"] as const satisfies readonly StorylineState[];

export const STRUCTURE_LOOK: Record<StorylineStructure, Look> = {
  LINEAR: { tone: "sand", icon: "ui-sort-lines" },
  BRANCHING: { tone: "blue", icon: "orig-verknuepfung" },
};

export const STATE_LOOK: Record<StorylineState, Look> = {
  PLANNED: { tone: "neutral", icon: "ui-clock" },
  RUNNING: { tone: "burgundy", icon: "ui-play" },
  COMPLETED: { tone: "ok", icon: "ui-check-circle" },
  ABANDONED: { tone: "neutral", icon: "ui-minus" },
};

const SECTION_KIND_LOOK: Record<StorylineSectionKind, Look> = {
  START: { tone: "green", icon: "ui-play" },
  SCENE: { tone: "neutral", icon: "orig-buch-oben" },
  END: { tone: "gold", icon: "ui-flag" },
  SIDE: { tone: "blue", icon: "ui-compass" },
};

const END_KIND_LOOK: Record<StorylineEndKind, Look> = {
  GOOD: { tone: "ok", icon: "ui-sparkle" },
  BITTER: { tone: "warn", icon: "ui-heart" },
  BAD: { tone: "danger", icon: "orig-totenkopf" },
  OPEN: { tone: "neutral", icon: "ui-compass" },
};

export const STEP_TYPE_LOOK: Record<StorylineStepType, Look> = {
  EXPLORATION: { tone: "green", icon: "ui-compass" },
  CONVERSATION: { tone: "blue", icon: "ui-users" },
  COMBAT: { tone: "rose", icon: "ui-swords" },
  PUZZLE: { tone: "violet", icon: "orig-buch" },
  CUTSCENE: { tone: "sand", icon: "orig-beschreibung" },
};

/** The look of a scene: an end by how it turns out, else by its kind. */
export const sectionLookOf = (section: Pick<StorylineSectionSummary, "kind" | "endKind">): Look =>
  section.kind === "END" && section.endKind ? END_KIND_LOOK[section.endKind] : SECTION_KIND_LOOK[section.kind];

const KIND_ORDER: Record<StorylineSectionKind, number> = { START: 0, SCENE: 1, END: 2, SIDE: 3 };

/** Start first, then scenes, ends, side scenes at the end of their act (they lie on no way), by name within. */
const compareSections = (left: StorylineSectionSummary, right: StorylineSectionSummary) =>
  KIND_ORDER[left.kind] - KIND_ORDER[right.kind] || left.name.localeCompare(right.name);

/** One act of a storyline with its scenes; `act` null holds the scenes in no act (or an act no longer there). */
export type ActGroup = { act: StorylineAct | null; sections: StorylineSectionSummary[] };

/** The storyline's scenes by act, in the order of its acts; scenes outside every act last. */
export function actGroupsOf(storyline: Pick<StorylineListItem, "acts" | "sections">): ActGroup[] {
  const keys = new Set(storyline.acts.map((act) => act.key));
  const sorted = [...storyline.sections].sort(compareSections);
  const groups: ActGroup[] = storyline.acts.map((act) => ({ act, sections: sorted.filter((section) => section.actKey === act.key) }));
  const loose = sorted.filter((section) => !section.actKey || !keys.has(section.actKey));
  return loose.length ? [...groups, { act: null, sections: loose }] : groups;
}

/** How many ways lead on from each scene. */
export function waysOutOf(storyline: Pick<StorylineListItem, "connections">): Map<string, number> {
  const ways = new Map<string, number>();
  for (const connection of storyline.connections) ways.set(connection.fromSectionId, (ways.get(connection.fromSectionId) ?? 0) + 1);
  return ways;
}

/** How a side scene is entered, as message keys: with a condition or freely, and whether it comes back. */
export const sideNoteKeys = (section: Pick<StorylineSectionSummary, "hasEntryCondition" | "repeatable">) =>
  [
    section.hasEntryCondition ? ("storylines.contents.sideEntry" as const) : ("storylines.contents.sideFree" as const),
    ...(section.repeatable ? (["storylines.contents.repeatable"] as const) : []),
  ];

/** One row of the list's tree. */
export type TreeRow =
  | { id: string; depth: 0; kind: "storyline"; storyline: StorylineListItem; hasChildren: boolean }
  | { id: string; depth: 1; kind: "act"; storyline: StorylineListItem; group: ActGroup; hasChildren: boolean }
  | { id: string; depth: 1 | 2; kind: "section"; storyline: StorylineListItem; section: StorylineSectionSummary; hasChildren: false };

export type TreeCriteria = { needle: string; structures: string[]; states: string[] };

const matchesText = (needle: string, ...texts: (string | null | undefined)[]) =>
  !needle || texts.some((text) => text && foldText(text).includes(needle));

/**
 * The tree's rows: storylines by name, each with its acts and their scenes. A search keeps the
 * storylines it hits and those with a scene it hits (then only those scenes); `collapsed` names the
 * storylines and acts shown closed (a search opens everything it hits).
 */
export function treeRowsOf(storylines: readonly StorylineListItem[], criteria: TreeCriteria, collapsed: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = [];
  const sorted = [...storylines].sort((left, right) => left.name.localeCompare(right.name));
  for (const storyline of sorted) {
    if (criteria.structures.length && !criteria.structures.includes(storyline.structure)) continue;
    if (criteria.states.length && !criteria.states.includes(storyline.state)) continue;
    const hitsItself = matchesText(criteria.needle, storyline.name, storyline.summary);
    const keep = (section: StorylineSectionSummary) => hitsItself || matchesText(criteria.needle, section.name, section.summary);
    const groups = actGroupsOf(storyline)
      .map((group) => ({
        group,
        sections: group.sections.filter(keep),
        hitsAct: !!criteria.needle && !!group.act && matchesText(criteria.needle, group.act.title, group.act.summary),
      }))
      .filter(({ sections, hitsAct }) => hitsItself || hitsAct || sections.length > 0);
    if (!hitsItself && groups.length === 0) continue;
    const searching = !!criteria.needle;
    rows.push({ id: storyline.id, depth: 0, kind: "storyline", storyline, hasChildren: groups.length > 0 });
    if (!searching && collapsed.has(storyline.id)) continue;
    for (const { group, sections, hitsAct } of groups) {
      const shown = hitsAct ? group.sections : sections;
      if (!group.act) {
        for (const section of shown) rows.push({ id: section.id, depth: 1, kind: "section", storyline, section, hasChildren: false });
        continue;
      }
      const actKey = `${storyline.id}:${group.act.key}`;
      rows.push({ id: actKey, depth: 1, kind: "act", storyline, group, hasChildren: shown.length > 0 });
      if (!searching && collapsed.has(actKey)) continue;
      for (const section of shown) rows.push({ id: section.id, depth: 2, kind: "section", storyline, section, hasChildren: false });
    }
  }
  return rows;
}

/** The dot of a route's colour (legend); strokes and arrows of the canvas use the same tokens. */
export const ROUTE_COLOR_DOT: Record<StorylineListItem["routes"][number]["color"], string> = {
  BURGUNDY: "bg-primary",
  BLUE: "bg-tag-blue-ink",
  GREEN: "bg-ok",
  GOLD: "bg-gold",
  VIOLET: "bg-violet",
  SAND: "bg-tag-sand-ink",
  ROSE: "bg-tag-rose-ink",
  TEAL: "bg-avatar-teal",
};
