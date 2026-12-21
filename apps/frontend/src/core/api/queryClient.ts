import { MutationCache, QueryCache, QueryClient } from "@tanstack/vue-query";
import { toValue } from "vue";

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

/** Data no save or message names: it shows something of everything else in the campaign. */
const FOLLOWING = new Set<unknown>(["history", "frame"]);
/** Changes with every step at the game table and says nothing about content. */
const NOT_FOLLOWED = new Set<unknown>(["game-table"]);

/** One save brings several messages shortly after another; they cost one reload. */
const FOLLOW_AFTER_MS = 500;

/**
 * An open history (the editors' "Verlauf") and what surrounds open content (`modules/content-frame`)
 * follow the campaign's other data: whenever anything of a campaign is invalidated (a save, a
 * picture, a link, a realtime message), loaded or not, they are stale at once and, where
 * open, reload once for all changes of the next moment.
 */
export class FollowingQueryClient extends QueryClient {
  private readonly followed = new Set<string>();

  override invalidateQueries: QueryClient["invalidateQueries"] = (filters = {}, options = {}) => {
    const [scope, campaignId, area] = (toValue(toValue(filters).queryKey) ?? []) as readonly unknown[];
    if (scope === "campaign" && typeof campaignId === "string" && area !== undefined && !FOLLOWING.has(area) && !NOT_FOLLOWED.has(area)) {
      this.followSoon(campaignId);
    }
    return super.invalidateQueries(filters, options);
  };

  private followSoon(campaignId: string): void {
    if (this.followed.has(campaignId)) return;
    this.followed.add(campaignId);
    this.reloadFollowing(campaignId, "none");
    setTimeout(() => {
      this.followed.delete(campaignId);
      this.reloadFollowing(campaignId, "active");
    }, FOLLOW_AFTER_MS);
  }

  private reloadFollowing(campaignId: string, refetchType: "none" | "active"): void {
    for (const area of FOLLOWING) void super.invalidateQueries({ queryKey: campaignKey(campaignId, area), refetchType });
  }
}

export function createAppQueryClient(): QueryClient {
  return new FollowingQueryClient({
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
