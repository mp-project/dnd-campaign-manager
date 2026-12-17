/**
 * PostHog itself, in its own chunk: `posthog.ts` imports it only after consent, so visitors without
 * consent never download it. What leaves the browser:
 * - page views from the router (`analytics`), not PostHog's own, so they carry the scrubbed page
 *   context; page leaves;
 * - the app's events (`ui_click` with `track_id`, forms) and autocaptured clicks, rage and dead
 *   clicks and heatmaps, without element text or attributes (no names, no links with slugs);
 * - session replays with every text and input masked and media blocked; addresses in them (page,
 *   network entries) without query, fragment and slug, no headers or bodies. `unmasked` (test
 *   phase only, `VITE_POSTHOG_UNMASKED`) shows texts, inputs and pictures in replays and element
 *   texts in clicks; Clerk's sign-in, registration and account forms stay blocked either way.
 * Every address in an event loses query, fragment and slug (`addressPrivacy`), titles are only
 * sent for public pages (app titles can name campaigns), users only by id. Errors stay with Sentry,
 * web vitals with Faro; surveys, tours, experiments and feature flags are off.
 */
import posthog, { type CaptureResult, type Properties } from "posthog-js";

import type { AnalyticsParams, PageContext } from "@/core/telemetry/analytics";
import { scrubAddress, scrubAddresses } from "@/core/telemetry/addressPrivacy";

export type PostHogClient = {
  capture(event: string, params: AnalyticsParams, page: PageContext | null): void;
  /** Links the browser to a signed-in account by id, or forgets it after signing out. */
  identify(userId: string | null): void;
  /** Stops everything until the page reloads (withdrawn consent). */
  stop(): void;
};

export type PostHogClientOptions = { key: string; host: string; environment: string; release: string; unmasked: boolean };

/** PostHog's app; links from the SDK (toolbar) lead there, not to the relay. */
const UI_HOST = "https://eu.posthog.com";

/** Elements whose content a replay never shows (uploaded pictures can be private content). */
const BLOCKED_MEDIA = "img, picture, video, audio, canvas, iframe, object, embed";
/** Clerk's components (sign-in, registration, account, its modals): never recorded, not even unmasked. */
const BLOCKED_CLERK = ".cl-rootBox, .cl-modalBackdrop";

function definedOnly(params: AnalyticsParams): Properties {
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined));
}

/** Heatmap data is keyed by the page's address, which has to lose its query and slug too. */
function scrubHeatmap(data: unknown): unknown {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  const scrubbed: Record<string, unknown[]> = {};
  for (const [address, entries] of Object.entries(data as Record<string, unknown>)) {
    const key = scrubAddress(address);
    scrubbed[key] = [...(scrubbed[key] ?? []), ...(Array.isArray(entries) ? entries : [entries])];
  }
  return scrubbed;
}

/**
 * What PostHog may send of an event: every address scrubbed, the title only as the app reports it
 * for the page shown (public pages their title, app pages the route name). Replay snapshots are
 * masked by the recorder itself (`maskCapturedNetworkRequestFn`).
 */
export function scrubEvent(result: CaptureResult | null, page: PageContext | null): CaptureResult | null {
  if (!result || result.event === "$snapshot") return result;

  const properties: Properties = scrubAddresses(result.properties);
  if ("title" in properties) {
    if (page) properties.title = page.page_title;
    else delete properties.title;
  }
  if ("$heatmap_data" in properties) properties.$heatmap_data = scrubHeatmap(properties.$heatmap_data);
  // Every event of a page names its pattern, so paths and funnels count it alike for every campaign.
  if ("$pathname" in properties && page) properties.$pathname = page.page_pattern;

  return {
    ...result,
    properties,
    ...(result.$set ? { $set: scrubAddresses(result.$set) } : {}),
    ...(result.$set_once ? { $set_once: scrubAddresses(result.$set_once) } : {}),
  };
}

export function startPostHogClient(options: PostHogClientOptions): PostHogClient {
  let page: PageContext | null = null;
  let identified: string | null = null;

  posthog.init(options.key, {
    api_host: options.host,
    ui_host: UI_HOST,
    defaults: "2026-08-30",
    person_profiles: "identified_only",
    persistence: "localStorage+cookie",
    // The router reports page views with the scrubbed context (`analytics`).
    capture_pageview: false,
    capture_pageleave: true,
    autocapture: true,
    mask_all_text: !options.unmasked,
    mask_all_element_attributes: !options.unmasked,
    rageclick: true,
    capture_dead_clicks: true,
    enable_heatmaps: true,
    // Errors go to Sentry, web vitals to Faro; network timings only for replays.
    capture_exceptions: false,
    capture_performance: { web_vitals: false, network_timing: true },
    disable_surveys: true,
    disable_product_tours: true,
    disable_conversations: true,
    disable_web_experiments: true,
    advanced_disable_feature_flags: true,
    session_recording: {
      // Password fields stay masked by the recorder in any case.
      maskAllInputs: !options.unmasked,
      ...(options.unmasked ? {} : { maskTextSelector: "*" }),
      maskAllElementAttributes: false,
      blockSelector: options.unmasked ? `iframe, object, embed, ${BLOCKED_CLERK}` : `${BLOCKED_MEDIA}, ${BLOCKED_CLERK}`,
      recordHeaders: false,
      recordBody: false,
      // Also masks the page address of the replay (its meta events), not only network entries.
      maskCapturedNetworkRequestFn: (request) => ({ ...request, name: scrubAddress(request.name) }),
    },
    before_send: (result) => scrubEvent(result, page),
  });
  posthog.register({ environment: options.environment, release: options.release });

  return {
    capture(event, params, context) {
      page = context;
      const pageProperties: Properties = context
        ? { page_name: context.page_name, page_type: context.page_type, language: context.language }
        : {};
      if (event === "page_view" && context) {
        posthog.capture("$pageview", {
          ...pageProperties,
          $current_url: context.page_location,
          $pathname: context.page_pattern,
          $referrer: context.page_referrer,
          title: context.page_title,
        });
        return;
      }
      posthog.capture(event, { ...pageProperties, ...definedOnly(params) });
    },
    identify(userId) {
      if (userId === identified) return;
      if (userId) posthog.identify(userId);
      else posthog.reset();
      identified = userId;
    },
    stop() {
      posthog.stopSessionRecording();
      posthog.opt_out_capturing();
    },
  };
}
