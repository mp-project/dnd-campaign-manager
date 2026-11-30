/**
 * Relays PostHog under the site's own address (`www.questaria.de/links/*`), so analytics doesn't
 * depend on a third-party host that blockers drop. `/links/static/*` and `/links/array/*` (the SDK's
 * scripts, e.g. the session recorder) go to PostHog's asset host, everything else to its ingestion
 * host, both in the EU.
 *
 * Nothing about the visitor passes beyond what PostHog needs: the site's cookies (Cookiebot,
 * Google Analytics, Clerk) and Cloudflare's headers with the client address and country are
 * dropped, so PostHog only sees Cloudflare's address (no geolocation; "Discard client IP data" is
 * on in the project as well), and PostHog sets no cookies through the site's domain.
 */
const PREFIX = "/links";
const INGEST_HOST = "eu.i.posthog.com";
const ASSET_HOST = "eu-assets.i.posthog.com";

const DROPPED_REQUEST_HEADERS = [
  "cookie",
  "x-forwarded-for",
  "x-forwarded-proto",
  "x-real-ip",
  "true-client-ip",
  "cf-connecting-ip",
  "cf-connecting-ipv6",
  "cf-ipcountry",
  "cf-ray",
  "cf-visitor",
  "cf-worker",
  "cdn-loop",
];

/** The PostHog address for a request below the prefix; null for anything else. */
export function targetOf(url) {
  if (url.pathname !== PREFIX && !url.pathname.startsWith(`${PREFIX}/`)) return null;
  const path = url.pathname.slice(PREFIX.length) || "/";
  const host = path.startsWith("/static/") || path.startsWith("/array/") ? ASSET_HOST : INGEST_HOST;
  return new URL(`https://${host}${path}${url.search}`);
}

export default {
  async fetch(request) {
    const target = targetOf(new URL(request.url));
    if (!target) return new Response("Not found", { status: 404 });

    const headers = new Headers(request.headers);
    for (const name of DROPPED_REQUEST_HEADERS) headers.delete(name);

    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const response = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: "manual",
    });

    const relayed = new Response(response.body, response);
    relayed.headers.delete("set-cookie");
    return relayed;
  },
};
