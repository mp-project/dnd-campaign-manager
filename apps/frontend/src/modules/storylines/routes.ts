import { toRefSegment } from "@dnd/contracts";
import type { LocationQuery, RouteLocationNamedRaw } from "vue-router";

/**
 * Where the storylines' overviews and editors lead. The list's own filters travel along in the query.
 */

/** The list's query without the act a new scene goes into. */
function listQueryOf(query: LocationQuery): LocationQuery {
  return Object.fromEntries(Object.entries(query).filter(([key]) => key !== "akt"));
}

/** The canvas page a route belongs to (its own page or a scene editor over it), else null. */
export function canvasPageOf(name: unknown): "campaign-storylines-board" | "campaign-storylines-focus" | null {
  if (typeof name !== "string") return null;
  if (name.startsWith("campaign-storylines-board")) return "campaign-storylines-board";
  if (name.startsWith("campaign-storylines-focus")) return "campaign-storylines-focus";
  return null;
}

export function storylinesRoutes(campaign: string, query: LocationQuery) {
  const params = { campaign };
  const listQuery = listQueryOf(query);
  return {
    list: (): RouteLocationNamedRaw => ({ name: "campaign-storylines", params, query: listQuery }),
    storyline: (storylineId: string): RouteLocationNamedRaw => ({
      name: "campaign-storylines-storyline",
      params: { ...params, storyline: toRefSegment(storylineId) },
      query: listQuery,
    }),
    section: (storylineId: string, sectionId: string): RouteLocationNamedRaw => ({
      name: "campaign-storylines-section",
      params: { ...params, storyline: toRefSegment(storylineId), section: toRefSegment(sectionId) },
      query: listQuery,
    }),
    /** The storyline's canvas: the whole board, or `act` in focus. */
    board: (storylineId: string): RouteLocationNamedRaw => ({
      name: "campaign-storylines-board",
      params: { ...params, storyline: toRefSegment(storylineId) },
    }),
    focus: (storylineId: string, act?: string): RouteLocationNamedRaw => ({
      name: "campaign-storylines-focus",
      params: { ...params, storyline: toRefSegment(storylineId) },
      query: act ? { akt: act } : {},
    }),
    newStoryline: (): RouteLocationNamedRaw => ({ name: "campaign-storylines-new", params, query: listQuery }),
    editStoryline: (storylineId: string): RouteLocationNamedRaw => ({
      name: "campaign-storylines-edit",
      params: { ...params, storyline: toRefSegment(storylineId) },
      query: listQuery,
    }),
    /** A new scene; `act` puts it into that act. */
    newSection: (storylineId: string, options: { act?: string } = {}): RouteLocationNamedRaw => ({
      name: "campaign-storylines-section-new",
      params: { ...params, storyline: toRefSegment(storylineId) },
      query: { ...listQuery, ...(options.act ? { akt: options.act } : {}) },
    }),
    /** A scene editor over the canvas page `page`; `act` puts a new scene into that act. */
    canvasSection: (
      page: "campaign-storylines-board" | "campaign-storylines-focus",
      storylineId: string,
      options: { sectionId?: string; act?: string | null; focusAct?: string | null } = {},
    ): RouteLocationNamedRaw => ({
      name: `${page}-section-${options.sectionId ? "edit" : "new"}`,
      params: {
        ...params,
        storyline: toRefSegment(storylineId),
        ...(options.sectionId ? { section: toRefSegment(options.sectionId) } : {}),
      },
      query: {
        ...(options.focusAct ? { akt: options.focusAct } : {}),
        ...(options.act && !options.sectionId ? { neuIn: options.act } : {}),
      },
    }),
    editSection: (storylineId: string, sectionId: string): RouteLocationNamedRaw => ({
      name: "campaign-storylines-section-edit",
      params: { ...params, storyline: toRefSegment(storylineId), section: toRefSegment(sectionId) },
      query: listQuery,
    }),
  };
}
