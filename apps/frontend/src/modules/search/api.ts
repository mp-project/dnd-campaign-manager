import { api, type ApiData, unwrap } from "@/core/api/client";

export type GlobalSearchResult = ApiData<"searchEverywhere">;
export type FoundPerson = GlobalSearchResult["people"][number];

/** Own campaigns (by name or member) and the people of shared campaigns; from two characters. */
export function searchEverywhere(q: string, signal?: AbortSignal) {
  return unwrap(api.GET("/api/v1/search", { params: { query: { q } }, ...(signal ? { signal } : {}) }));
}
