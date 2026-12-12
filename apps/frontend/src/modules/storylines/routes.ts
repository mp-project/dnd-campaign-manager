import { toRefSegment } from "@dnd/contracts";
import type { LocationQuery, RouteLocationRaw } from "vue-router";

/**
 * Where the storylines' dialogs and editors lead. An editor opened from the list's menu carries
 * `zurueck=liste` and closes back to the list; opened from a dialog it closes back to that dialog.
 * The list's own filters travel along in the query.
 */
const BACK_TO_LIST = "liste";

/** The list's query without the editor's way back and act. */
function listQueryOf(query: LocationQuery): LocationQuery {
  return Object.fromEntries(Object.entries(query).filter(([key]) => key !== "zurueck" && key !== "akt"));
}

export const backsToList = (query: LocationQuery) => query.zurueck === BACK_TO_LIST;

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
  const editorQuery = (fromList: boolean) => (fromList ? { ...listQuery, zurueck: BACK_TO_LIST } : listQuery);
  return {
    list: (): RouteLocationRaw => ({ name: "campaign-storylines", params, query: listQuery }),
    storyline: (storylineId: string): RouteLocationRaw => ({
      name: "campaign-storylines-storyline",
      params: { ...params, storyline: toRefSegment(storylineId) },
      query: listQuery,
    }),
    section: (storylineId: string, sectionId: string): RouteLocationRaw => ({
      name: "campaign-storylines-section",
      params: { ...params, storyline: toRefSegment(storylineId), section: toRefSegment(sectionId) },
      query: listQuery,
    }),
    /** The storyline's canvas: the whole board, or `act` in focus. */
    board: (storylineId: string): RouteLocationRaw => ({
      name: "campaign-storylines-board",
      params: { ...params, storyline: toRefSegment(storylineId) },
    }),
    focus: (storylineId: string, act?: string): RouteLocationRaw => ({
      name: "campaign-storylines-focus",
      params: { ...params, storyline: toRefSegment(storylineId) },
      query: act ? { akt: act } : {},
    }),
    newStoryline: (): RouteLocationRaw => ({ name: "campaign-storylines-new", params, query: editorQuery(true) }),
    editStoryline: (storylineId: string, fromList = false): RouteLocationRaw => ({
      name: "campaign-storylines-edit",
      params: { ...params, storyline: toRefSegment(storylineId) },
      query: editorQuery(fromList),
    }),
    /** A new scene; `act` puts it into that act. */
    newSection: (storylineId: string, options: { act?: string; fromList?: boolean } = {}): RouteLocationRaw => ({
      name: "campaign-storylines-section-new",
      params: { ...params, storyline: toRefSegment(storylineId) },
      query: { ...editorQuery(!!options.fromList), ...(options.act ? { akt: options.act } : {}) },
    }),
    /** A scene editor over the canvas page `page`; `act` puts a new scene into that act. */
    canvasSection: (
      page: "campaign-storylines-board" | "campaign-storylines-focus",
      storylineId: string,
      options: { sectionId?: string; act?: string | null; focusAct?: string | null } = {},
    ): RouteLocationRaw => ({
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
    editSection: (storylineId: string, sectionId: string, fromList = false): RouteLocationRaw => ({
      name: "campaign-storylines-section-edit",
      params: { ...params, storyline: toRefSegment(storylineId), section: toRefSegment(sectionId) },
      query: editorQuery(fromList),
    }),
  };
}
