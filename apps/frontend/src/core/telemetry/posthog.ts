/**
 * PostHog (product analytics and session replay) runs only with the consent for "statistics": the
 * SDK loads as its own chunk when the consent is given; a withdrawal stops it and reloads the page
 * without it (`consent`), and every decline removes what it stored (cookies, local and session
 * storage). Without `VITE_POSTHOG_KEY` it never loads. It talks to PostHog's EU cloud through
 * `/links` on the app's own origin (`VITE_POSTHOG_HOST` overrides it): in production a Cloudflare
 * Worker (`infra/cloudflare/posthog-relay`), in development the Vite proxy, so blockers that drop
 * PostHog's hosts don't drop the app's analytics.
 *
 * It gets the app's events from `analytics` (page views with scrubbed addresses, marked clicks and
 * forms), plus its own autocapture of clicks without text or attributes, rage and dead clicks,
 * heatmaps and session replays with all text and inputs masked and media blocked. Signed-in users
 * are identified by their internal id only (never an email or name); `posthogClient` scrubs what
 * leaves the browser.
 */
import { hashKey, type QueryClient } from "@tanstack/vue-query";

import { type Me, meQuery } from "@/core/auth/session";
import { onStatisticsConsent, onStatisticsDeclined } from "@/core/consent/consent";
import { logger } from "@/core/log";
import type { AnalyticsParams, AnalyticsSink, PageContext } from "@/core/telemetry/analytics";
import { removeCookies } from "@/core/telemetry/cookies";
import type { PostHogClient } from "@/core/telemetry/posthogClient";

/** The relay on the app's own origin (Cloudflare Worker, Vite proxy). */
const RELAY_PATH = "/links";
const MAX_EARLY_EVENTS = 20;
/** PostHog's keys in cookies and storage (`ph_<key>_posthog`, `ph_…`, `__ph_opt_in_out_…`). */
const POSTHOG_KEY = /^_?_?ph_/;

function postHogKey(): string {
  return import.meta.env.VITE_POSTHOG_KEY?.trim() ?? "";
}

function postHogHost(): string {
  return import.meta.env.VITE_POSTHOG_HOST?.trim() || RELAY_PATH;
}

/** Removes what PostHog stored; storage that is blocked holds nothing either. */
function forgetPostHogStorage(): void {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      const storage = window[name];
      const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
      for (const key of keys) if (key && POSTHOG_KEY.test(key)) storage.removeItem(key);
    } catch {
      // Blocked storage: nothing could have been stored.
    }
  }
  removeCookies(POSTHOG_KEY);
}

/** Starts PostHog; returns the sink for the app's events (`installAnalytics`), null without a key. */
export function installPostHog(queryClient: QueryClient): AnalyticsSink | null {
  const key = postHogKey();
  if (!key) return null;

  let client: PostHogClient | null = null;
  let loading = false;
  let active = false;
  let userId: string | null = null;
  const early: [string, AnalyticsParams, PageContext | null][] = [];

  const meHash = hashKey(meQuery.queryKey);
  queryClient.getQueryCache().subscribe((event) => {
    if (event.query.queryHash !== meHash) return;
    if (event.type === "removed") userId = null;
    else if (event.type === "updated") userId = (event.query.state.data as Me | undefined)?.id ?? null;
    else return;
    client?.identify(userId);
  });

  onStatisticsDeclined(forgetPostHogStorage);

  onStatisticsConsent((granted) => {
    active = granted;
    // A withdrawal reloads the page (`consent`); until then nothing is sent.
    if (!granted) {
      client?.stop();
      return;
    }
    if (client || loading) return;
    loading = true;

    void import("@/core/telemetry/posthogClient")
      .then(({ startPostHogClient }) => {
        // The consent may have been withdrawn while the chunk loaded.
        if (client || !active) return;
        client = startPostHogClient({
          key,
          host: postHogHost(),
          environment: import.meta.env.VITE_APP_ENV || import.meta.env.MODE,
          release: import.meta.env.VITE_APP_RELEASE || "dev",
          unmasked: import.meta.env.VITE_POSTHOG_UNMASKED === "true",
        });
        client.identify(userId);
        for (const [event, params, page] of early.splice(0)) client.capture(event, params, page);
      })
      .catch((error: unknown) => {
        // A blocked or outdated chunk: the app works without analytics.
        logger.warn("PostHog could not be loaded", { task: "posthog", message: String(error) });
      });
  });

  return (event, params, page) => {
    if (!active) return;
    if (client) client.capture(event, params, page);
    else if (early.length < MAX_EARLY_EVENTS) early.push([event, params, page]);
  };
}
