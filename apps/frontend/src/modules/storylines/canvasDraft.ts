/**
 * The ways of a storyline while they are changed on the canvas: a draft over the stored ones that
 * nothing sends until the page saves. New ways come from a scene's "+", existing ones are moved by
 * pulling their arrow (or their start) to another scene, changed or removed in the side panel.
 *
 * `wayProblem` mirrors the API's rules for where a way may run (not to itself, never on from an end,
 * no way to or from a side scene, one way per pair of scenes, at most one way on from a scene of a
 * linear storyline), so a refused
 * gesture is told at once instead of after saving.
 */
import { freeKey } from "@/core/ui/formRows";

import type { Storyline } from "./api";
import { activeSections } from "./canvasLayout";

export type Way = Storyline["connections"][number];
export type WayProblem = "self" | "fromEnd" | "side" | "pair" | "linear" | "inactive";

/** Why a way from `from` to `to` can't be (`except`: the way being moved, which doesn't count). */
export function wayProblem(
  storyline: Pick<Storyline, "structure" | "sections">,
  ways: readonly Way[],
  from: string,
  to: string,
  except?: string,
): WayProblem | null {
  if (from === to) return "self";
  const active = new Map(activeSections(storyline).map((section) => [section.id, section]));
  const source = active.get(from);
  if (!source || !active.has(to)) return "inactive";
  if (source.kind === "END") return "fromEnd";
  if (source.kind === "SIDE" || active.get(to)?.kind === "SIDE") return "side";
  const others = ways.filter((way) => way.key !== except);
  if (others.some((way) => way.fromSectionId === from && way.toSectionId === to)) return "pair";
  if (storyline.structure === "LINEAR" && others.some((way) => way.fromSectionId === from)) return "linear";
  return null;
}

/** A new way taken at every outcome, without condition, route or note. */
export function newWay(ways: readonly Way[], from: string, to: string): Way {
  return { key: freeKey("way", ways), fromSectionId: from, toSectionId: to, outcomeKeys: [], note: null, condition: null, routeKey: null };
}

/** The way moved to new ends; outcomes stay only while it still starts at the same scene. */
export function movedWay(way: Way, from: string, to: string): Way {
  return { ...way, fromSectionId: from, toSectionId: to, outcomeKeys: from === way.fromSectionId ? way.outcomeKeys : [] };
}

const sameWay = (left: Way, right: Way) => JSON.stringify(left) === JSON.stringify(right);

/** The ways the draft adds or changes (to mark them), and how many changes it holds in all (removals too). */
export function wayChanges(stored: readonly Way[], draft: readonly Way[]): { changed: Set<string>; count: number } {
  const before = new Map(stored.map((way) => [way.key, way]));
  const after = new Set(draft.map((way) => way.key));
  const changed = new Set(draft.filter((way) => !before.has(way.key) || !sameWay(before.get(way.key)!, way)).map((way) => way.key));
  const removed = stored.filter((way) => !after.has(way.key)).length;
  return { changed, count: changed.size + removed };
}

/** The connections as the update request takes them. */
export const connectionsBody = (ways: readonly Way[]) =>
  ways.map((way) => ({
    key: way.key,
    fromSectionId: way.fromSectionId,
    toSectionId: way.toSectionId,
    outcomeKeys: way.outcomeKeys,
    note: way.note,
    condition: way.condition,
    routeKey: way.routeKey,
  }));
