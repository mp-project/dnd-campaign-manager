import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { api, type ApiData, unwrap } from "@/core/api/client";
import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";
import type { ContentLanguage } from "@/core/content/language";

import { useSettledTerm } from "./settledTerm";

export { SEARCH_DEBOUNCE_MS } from "./settledTerm";

export type SearchHit = ApiData<"searchCampaign">["items"][number];
export type SearchAssetType = SearchHit["assetType"];

/**
 * The backend searches from two characters, from one within a type filter (a picker), and lists a
 * type by name without a term when the picker asks for it (`listEmpty`).
 */
export function searchable(term: string, types: readonly SearchAssetType[] | undefined, listEmpty = false): boolean {
  const trimmed = term.trim();
  return trimmed.length >= 2 || (!!types?.length && (trimmed.length >= 1 || listEmpty));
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
  /** A group of the one type in `types` (`facet` of the hits, e.g. the notes' category). */
  facet?: MaybeRefOrGetter<string | undefined>;
  /** With `types`: list them by name before anything is typed. */
  listEmpty?: boolean;
  /** Leaves out content stated to be in another language. */
  language?: MaybeRefOrGetter<ContentLanguage | null | undefined>;
  limit?: number;
}) {
  const settled = useSettledTerm(options.term);

  const types = computed(() => toValue(options.types));
  const campaignId = computed(() => toValue(options.campaignId));
  const facet = computed(() => toValue(options.facet));
  const language = computed(() => toValue(options.language) ?? null);
  const can = () => searchable(settled.value, types.value, options.listEmpty);
  const query = useQuery(
    computed(() => ({
      queryKey: campaignKey(campaignId.value ?? "", "search", settled.value, types.value?.join(",") ?? "", facet.value ?? "", language.value ?? "", options.limit ?? 20),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        unwrap(
          api.GET("/api/v1/campaigns/{campaignId}/search", {
            params: {
              path: { campaignId: campaignId.value ?? "" },
              query: {
                q: settled.value,
                limit: options.limit ?? 20,
                ...(types.value?.length ? { types: [...types.value] } : {}),
                ...(facet.value && types.value?.length === 1 ? { facet: facet.value } : {}),
                ...(language.value ? { language: [language.value] } : {}),
              },
            },
            signal,
          }),
        ),
      enabled: campaignId.value !== null && can(),
      ...cachePolicy("list"),
      placeholderData: keepPreviousData,
    })),
  );

  return {
    hits: computed<SearchHit[]>(() => (can() ? (query.data.value?.items ?? []) : [])),
    /** True while the hits don't belong to what is typed yet. */
    pending: computed(() => settled.value !== toValue(options.term).trim() || query.isFetching.value),
    error: query.error,
  };
}
