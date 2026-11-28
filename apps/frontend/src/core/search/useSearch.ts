import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { api, type ApiData, unwrap } from "@/core/api/client";
import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { useSettledTerm } from "./settledTerm";

export { SEARCH_DEBOUNCE_MS } from "./settledTerm";

export type SearchHit = ApiData<"searchCampaign">["items"][number];
export type SearchAssetType = SearchHit["assetType"];

/** The backend searches from two characters, from one within a type filter (a picker). */
export function searchable(term: string, types: readonly SearchAssetType[] | undefined): boolean {
  const trimmed = term.trim();
  return trimmed.length >= 2 || (trimmed.length >= 1 && !!types?.length);
}

/**
 * Searches the campaign's content as the person types (pickers, mentions, quick search): waits for a
 * pause in typing, cancels the request of an older term, keeps the last hits while the next ones
 * load. What each member finds is decided by the backend.
 */
export function useSearch(options: {
  campaignId: MaybeRefOrGetter<string | null>;
  term: MaybeRefOrGetter<string>;
  types?: MaybeRefOrGetter<readonly SearchAssetType[] | undefined>;
  limit?: number;
}) {
  const settled = useSettledTerm(options.term);

  const types = computed(() => toValue(options.types));
  const campaignId = computed(() => toValue(options.campaignId));
  const query = useQuery(
    computed(() => ({
      queryKey: campaignKey(campaignId.value ?? "", "search", settled.value, types.value?.join(",") ?? "", options.limit ?? 20),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        unwrap(
          api.GET("/api/v1/campaigns/{campaignId}/search", {
            params: {
              path: { campaignId: campaignId.value ?? "" },
              query: {
                q: settled.value,
                limit: options.limit ?? 20,
                ...(types.value?.length ? { types: [...types.value] } : {}),
              },
            },
            signal,
          }),
        ),
      enabled: campaignId.value !== null && searchable(settled.value, types.value),
      ...cachePolicy("list"),
      placeholderData: keepPreviousData,
    })),
  );

  return {
    hits: computed<SearchHit[]>(() => (searchable(settled.value, types.value) ? (query.data.value?.items ?? []) : [])),
    /** True while the hits don't belong to what is typed yet. */
    pending: computed(() => settled.value !== toValue(options.term).trim() || query.isFetching.value),
    error: query.error,
  };
}
