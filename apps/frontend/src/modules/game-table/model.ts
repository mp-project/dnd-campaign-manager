import type { ConditionNode, StorylineCondition } from "@/modules/storylines/conditions";

import type { ConditionCheck, TableCharacter, TableScene, TableSession, TableVisit } from "./api";

/** How long the session has been played, pauses left out; while paused the clock stands. */
export function elapsedMs(session: Pick<TableSession, "startedAt" | "pausedAt" | "pausedMs">, now: number): number {
  const until = session.pausedAt ? new Date(session.pausedAt).getTime() : now;
  return Math.max(0, until - new Date(session.startedAt).getTime() - session.pausedMs);
}

const pad = (value: number) => String(value).padStart(2, "0");

/** "2:05:09" */
export function clockText(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

const START_AHEAD_MS = 12 * 60 * 60 * 1000;

/** Whether the evening is near enough to offer starting it outside its own dialog. */
export const startsSoon = (session: { startsAt: string }, now = Date.now()): boolean =>
  new Date(session.startsAt).getTime() - now < START_AHEAD_MS;

/** The group by where it is, the biggest part first; `locationAssetId` null for those nobody placed yet. */
export function groupByPlace(characters: readonly TableCharacter[]) {
  const parts = new Map<string | null, TableCharacter[]>();
  for (const character of characters) {
    parts.set(character.locationAssetId, [...(parts.get(character.locationAssetId) ?? []), character]);
  }
  return [...parts]
    .map(([locationAssetId, members]) => ({ locationAssetId, members }))
    .sort((a, b) => Number(a.locationAssetId === null) - Number(b.locationAssetId === null) || b.members.length - a.members.length);
}

/** The characters at the table; without any player noted as there, the whole group. */
export function charactersAtTable(characters: readonly TableCharacter[]): TableCharacter[] {
  const present = characters.filter((character) => character.present);
  return present.length ? present : [...characters];
}

type CheckedWay<Link> = { link: Link; check: ConditionCheck | null };
export type WayGroup<Link> = { outcomeKey: string | null; label: string | null; ways: CheckedWay<Link>[] };

/**
 * The ways on with their checks. With the outcome noted (or none to choose from) those open after
 * it, in one group; before that one group per outcome, so the game master sees where each leads,
 * and a last one for ways any outcome takes.
 */
export function wayGroups<Link extends { key: string; outcomeKeys: string[] }>(
  links: readonly Link[],
  checks: TableScene["ways"],
  outcomes: readonly { key: string; label: string }[],
  outcomeKey: string | null,
): WayGroup<Link>[] {
  const byKey = new Map(checks.map((entry) => [entry.key, entry.check]));
  const ways = links.map((link) => ({ link, check: byKey.get(link.key) ?? null }));
  if (outcomeKey !== null || !outcomes.length) {
    const open = ways.filter(({ link }) => !link.outcomeKeys.length || (outcomeKey !== null && link.outcomeKeys.includes(outcomeKey)));
    return open.length ? [{ outcomeKey, label: null, ways: open }] : [];
  }
  const groups: WayGroup<Link>[] = outcomes.map(({ key, label }) => ({
    outcomeKey: key,
    label,
    ways: ways.filter(({ link }) => link.outcomeKeys.includes(key)),
  }));
  return [...groups, { outcomeKey: null, label: null, ways: ways.filter(({ link }) => !link.outcomeKeys.length) }].filter(
    (group) => group.ways.length > 0,
  );
}

/** One line of a condition written out: a group's heading, or a test with how it stands right now. */
export type CheckedLine = { depth: number; node: ConditionNode; result: ConditionCheck["result"] | null; actual: string | null };

const INVERTED = { MET: "UNMET", UNMET: "MET", UNKNOWN: "UNKNOWN" } as const;

/** The condition with what the server found for each of its tests (`facts` by path); a negated test shows the result of its negation. */
export function checkedLines(condition: StorylineCondition, check: ConditionCheck): CheckedLine[] {
  const facts = new Map(check.facts.map((fact) => [fact.path, fact]));
  const lines: CheckedLine[] = [];
  const visit = (node: StorylineCondition, path: string[], depth: number, negated: boolean): void => {
    if (node.type === "NOT") {
      visit(node.condition, [...path, "condition"], depth, !negated);
      return;
    }
    if ("conditions" in node) {
      lines.push({ depth, node: { kind: "group", mode: node.type, negated, children: [] }, result: null, actual: null });
      node.conditions.forEach((child, index) => visit(child, [...path, "conditions", String(index)], depth + 1, false));
      return;
    }
    const fact = facts.get(path.join("."));
    const result = fact?.result ?? "UNKNOWN";
    lines.push({ depth, node: { kind: "test", negated, test: node }, result: negated ? INVERTED[result] : result, actual: fact?.actual ?? null });
  };
  visit(condition, [], 0, false);
  return lines;
}

type Effect = { key: string; outcomeKey: string | null };

/**
 * The effects to suggest for a visit: those of its outcome and of every one, plus what was taken
 * over while another outcome was noted (`stale`); `waiting` counts those that depend on an outcome
 * nobody noted yet.
 */
export function suggestionsOf<E extends Effect>(effects: readonly E[], visit: Pick<TableVisit, "outcomeKey" | "appliedEffectKeys">) {
  const applied = new Set(visit.appliedEffectKeys);
  const fits = (effect: E) => effect.outcomeKey === null || effect.outcomeKey === visit.outcomeKey;
  return {
    items: effects
      .filter((effect) => fits(effect) || applied.has(effect.key))
      .map((effect) => ({ effect, applied: applied.has(effect.key), stale: !fits(effect) })),
    waiting: visit.outcomeKey === null ? effects.filter((effect) => effect.outcomeKey !== null && !applied.has(effect.key)).length : 0,
  };
}

/** The main scene a side scene was entered from, to go back to; null when there is none. */
export function mainSceneBefore(visits: readonly TableVisit[], currentVisitId: string, sideSectionIds: ReadonlySet<string>): TableVisit | null {
  const index = visits.findIndex((visit) => visit.id === currentVisitId);
  const earlier = visits.slice(0, Math.max(index, 0)).filter((visit) => visit.sectionName !== null && !sideSectionIds.has(visit.sectionId));
  return earlier.at(-1) ?? null;
}
