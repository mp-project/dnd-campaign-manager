import { api, type ApiData, unwrap } from "@/core/api/client";
import type { paths } from "@/core/api/generated/schema";

/**
 * The history API: field changes of a row (and of the rows belonging to it), one version of a
 * row, undoing a whole action and restoring a row to an earlier version. Rights are the server's:
 * only those who may change the content read its history (others get 404).
 */

type ListAnswer = paths["/api/v1/history/{entityType}/{entityId}"]["get"]["responses"][200]["content"]["application/json"];
export type FieldChange = ListAnswer["data"][number];

/** One page of changes, newest first; `before` is the `nextBefore` of the page before. */
export function listHistory(entityType: string, entityId: string, before?: number) {
  return unwrap(
    api.GET("/api/v1/history/{entityType}/{entityId}", {
      params: { path: { entityType, entityId }, query: { limit: 100, includeChildren: true, ...(before ? { before } : {}) } },
    }),
  );
}

/** All values of a row at a version. */
export function getVersion(entityType: string, entityId: string, version: number) {
  return unwrap(api.GET("/api/v1/history/{entityType}/{entityId}/versions/{version}", { params: { path: { entityType, entityId, version } } }));
}

/** Undoes every change of an action, as a new action. */
export function revertAction(actionId: string) {
  return unwrap(api.POST("/api/v1/history/actions/{actionId}/revert", { params: { path: { actionId } }, body: {} }));
}

/** Sets a row back to its values at a version, as a new action. */
export function restoreVersion(entityType: string, entityId: string, version: number) {
  return unwrap(api.POST("/api/v1/history/{entityType}/{entityId}/versions/{version}/restore", { params: { path: { entityType, entityId, version } }, body: {} }));
}

export type RecentContent = ApiData<"listMyRecentContent">["data"][number];

/** Content the account changed lately in its campaigns and still reads (dashboard). */
export function listMyRecentContent() {
  return unwrap(api.GET("/api/v1/me/recent-content"));
}
