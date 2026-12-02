import { api, unwrap } from "@/core/api/client";

/** Own campaigns (by name or member) and the people of shared campaigns; from two characters. */
export function searchEverywhere(q: string, signal?: AbortSignal) {
  return unwrap(api.GET("/api/v1/search", { params: { query: { q } }, ...(signal ? { signal } : {}) }));
}
