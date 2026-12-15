import { MutationCache, QueryCache, QueryClient } from "@tanstack/vue-query";

import { isApiError } from "@/core/api/errors";
import { reportError } from "@/core/log/reportError";

/**
 * Query keys start with their scope, so whole scopes can be dropped at once:
 * `["global", …]` (catalog, rulesets), `["me", …]` (account), `["campaign", campaignId, …]`.
 */
export const globalKey = (...parts: readonly unknown[]) => ["global", ...parts] as const;
export const meKey = (...parts: readonly unknown[]) => ["me", ...parts] as const;
export const campaignKey = (campaignId: string, ...parts: readonly unknown[]) =>
  ["campaign", campaignId, ...parts] as const;

/** 4xx answers won't change by asking again (rights, validation, conflicts); the rest gets two retries. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && error.status >= 400 && error.status < 500) {
    return error.status === 408 && failureCount < 2;
  }
  return failureCount < 2;
}

export function createAppQueryClient(): QueryClient {
  const queryClient = new QueryClient({
    // Pages show their own reaction to a failed request; the caches only report what was
    // unexpected (5xx, unknown errors), once per failure after the retries.
    queryCache: new QueryCache({
      onError: (error, query) => reportError(error, { source: "query", scope: query.queryKey[0] }),
    }),
    mutationCache: new MutationCache({
      onError: (error) => reportError(error, { source: "mutation" }),
    }),
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 0 },
      // Writes are never repeated on their own: the history would record them twice.
      mutations: { retry: false },
    },
  });
  followHistory(queryClient);
  return queryClient;
}

/**
 * An open history (the editors' "Verlauf") follows the campaign's other data: whenever anything of
 * a campaign is invalidated (a save, a picture, a link, a realtime message), its history reloads
 * too, once per tick. Only open histories refetch; closed ones are just marked stale.
 */
export function followHistory(queryClient: QueryClient): () => void {
  const pending = new Set<string>();

  return queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "invalidate") return;
    const [scope, campaignId, area] = event.query.queryKey as readonly unknown[];
    if (scope !== "campaign" || typeof campaignId !== "string" || area === "history" || pending.has(campaignId)) return;
    pending.add(campaignId);
    queueMicrotask(() => {
      pending.delete(campaignId);
      void queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "history") });
    });
  });
}

/** Logout or expired session: nothing of the previous user may stay in memory. */
export function clearSessionCache(queryClient: QueryClient): void {
  queryClient.clear();
}

/**
 * The Clerk session changed while pages may stay open (signed out or in as somebody else in
 * another tab): every query is reset rather than removed, so an open page drops the last
 * account's data and loads again for the new session (a refused one leads to the sign-in) instead
 * of holding removed queries that never refresh.
 */
export function resetSessionCache(queryClient: QueryClient): void {
  queryClient.getMutationCache().clear();
  void queryClient.resetQueries();
}

/**
 * Leaving a campaign, or a changed role in it: its data was loaded with other rights (GM fields,
 * drafts, shares), so it is dropped instead of refetched in place.
 */
export function clearCampaignCache(queryClient: QueryClient, campaignId: string): void {
  queryClient.removeQueries({ queryKey: campaignKey(campaignId) });
}
