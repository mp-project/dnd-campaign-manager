import {
  type DefaultError,
  type InfiniteData,
  type QueryKey,
  useInfiniteQuery,
  type UseInfiniteQueryOptions,
  useQuery,
  type UseQueryOptions,
} from "@tanstack/vue-query";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

/**
 * A query of a campaign (its module's query factory, e.g. `settingsQuery`), run once the campaign
 * is known and, when `when` is given, it allows it too (a note id from the address). Until then the
 * query waits instead of asking for an empty id. The factory is read reactively, so it may add
 * options of its own (filters, `refetchInterval`).
 */
export function useCampaignQuery<TQueryFnData, TError = DefaultError, TData = TQueryFnData, TQueryKey extends QueryKey = QueryKey>(
  campaignId: MaybeRefOrGetter<string | null | undefined>,
  options: (campaignId: string) => UseQueryOptions<TQueryFnData, TError, TData, TQueryFnData, TQueryKey>,
  when: () => boolean = () => true,
) {
  return useQuery(
    computed(() => {
      const id = toValue(campaignId);

      return { ...options(id ?? ""), enabled: !!id && when() };
    }),
  );
}

/** {@link useCampaignQuery} for lists loaded page by page (`infiniteQueryOptions`). */
export function useCampaignInfiniteQuery<
  TQueryFnData,
  TError = DefaultError,
  TData = InfiniteData<TQueryFnData>,
  TQueryKey extends QueryKey = QueryKey,
  TPageParam = unknown,
>(
  campaignId: MaybeRefOrGetter<string | null | undefined>,
  options: (campaignId: string) => UseInfiniteQueryOptions<TQueryFnData, TError, TData, TQueryKey, TPageParam>,
  when: () => boolean = () => true,
) {
  return useInfiniteQuery(
    computed(() => {
      const id = toValue(campaignId);

      return { ...options(id ?? ""), enabled: !!id && when() };
    }),
  );
}
