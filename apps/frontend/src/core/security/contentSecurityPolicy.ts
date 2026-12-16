/*
 * The Content-Security-Policy of the production frontend, built from the same settings as the app
 * (`VITE_*` of the build), so every environment allows exactly the services it turned on. The build
 * (`scripts/csp-header.ts`) writes it as an nginx snippet; nginx sends it with every answer.
 *
 * For now it is only reported (`Content-Security-Policy-Report-Only`): the browser blocks nothing
 * and sends what it would have blocked to Sentry's security endpoint. Once the reports are quiet the
 * same policy can be enforced. Plain functions without the browser, shared by the build script, the
 * end-to-end server and the tests.
 */

/** The build settings the policy reads (the `VITE_*` of the frontend's `.env`). */
export type CspSettings = Partial<
  Record<
    | "VITE_API_BASE_URL"
    | "VITE_CLERK_PUBLISHABLE_KEY"
    | "VITE_COOKIEBOT_ID"
    | "VITE_GTM_ID"
    | "VITE_POSTHOG_KEY"
    | "VITE_POSTHOG_HOST"
    | "VITE_FARO_URL"
    | "VITE_SENTRY_DSN"
    | "VITE_PUSHER_BEAMS_INSTANCE_ID"
    | "VITE_APP_ENV"
    | "VITE_APP_RELEASE",
    string
  >
>;

type Directive =
  | "default-src"
  | "script-src"
  | "style-src"
  | "img-src"
  | "media-src"
  | "font-src"
  | "connect-src"
  | "frame-src"
  | "worker-src"
  | "manifest-src"
  | "object-src"
  | "base-uri"
  | "form-action"
  | "frame-ancestors";

/** The origin of an absolute address; nothing for relative or broken ones (they are the own origin). */
export function originOf(address: string | undefined): string | null {
  // Relative addresses ("/api/v1", "/links") are the app's own origin, which 'self' covers.
  if (!address?.trim() || !URL.canParse(address.trim())) return null;
  const url = new URL(address.trim());
  return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
}

/**
 * Clerk's Frontend API host, encoded in the publishable key (`pk_live_<base64 of "host$">`; Clerk
 * leaves the base64 padding off, so it is put back before decoding).
 */
export function clerkFrontendApi(publishableKey: string | undefined): string | null {
  const encoded = /^pk_(?:test|live)_([A-Za-z0-9+/]+)={0,2}$/.exec(publishableKey?.trim() ?? "")?.[1];
  if (!encoded || encoded.length % 4 === 1) return null;
  const host = atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")).replace(/\$$/, "");
  return /^[a-z0-9.-]+$/i.test(host) ? `https://${host}` : null;
}

/** Sentry's endpoint for CSP reports, from the frontend's DSN (`https://<key>@<host>/<project>`). */
export function sentryReportUri(settings: CspSettings): string | null {
  const dsn = settings.VITE_SENTRY_DSN?.trim();
  if (!dsn || !URL.canParse(dsn)) return null;
  const url = new URL(dsn);
  const project = url.pathname.replace(/^\/+|\/+$/g, "");
  if (!url.username || !project) return null;
  const query = new URLSearchParams({ sentry_key: url.username });
  if (settings.VITE_APP_ENV) query.set("sentry_environment", settings.VITE_APP_ENV);
  if (settings.VITE_APP_RELEASE) query.set("sentry_release", settings.VITE_APP_RELEASE);
  return `${url.origin}/api/${project}/security/?${query.toString()}`;
}

/** The policy's directives with their sources, for the settings of one build. */
export function cspDirectives(settings: CspSettings): Record<Directive, string[]> {
  const set = (value: string | undefined) => !!value?.trim();
  const directives: Record<Directive, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'"],
    // Vue style bindings, GSAP and Clerk set inline styles; prerendered pages carry style attributes.
    "style-src": ["'self'", "'unsafe-inline'"],
    // Any https host: uploaded pictures come through signed links the backend hands out, from
    // wherever it stores them, so the frontend doesn't need to know the storage. data: and blob:
    // for generated pictures (previews, Sentry Replay's snapshots).
    "img-src": ["'self'", "data:", "blob:", "https:"],
    // Music and sounds come through the same signed links as pictures; blob: for files played
    // before they are uploaded.
    "media-src": ["'self'", "blob:", "https:"],
    "font-src": ["'self'"],
    "connect-src": ["'self'"],
    "frame-src": ["'self'"],
    // Sentry Replay and Clerk start workers from blob: addresses.
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  const add = (directive: Directive, ...sources: Array<string | null>) => {
    for (const source of sources) if (source && !directives[directive].includes(source)) directives[directive].push(source);
  };

  // The API and the realtime gateway behind it (Socket.IO on the API's origin, WebSocket or polling).
  const api = originOf(settings.VITE_API_BASE_URL);
  add("connect-src", api, api ? api.replace(/^http/, "ws") : null);

  const clerk = clerkFrontendApi(settings.VITE_CLERK_PUBLISHABLE_KEY);
  if (clerk) {
    // Its bot protection loads from Clerk's CDN and its client hosts (a loader script there too) and
    // probes those on several ports.
    add("script-src", clerk, "https://challenges.cloudflare.com", "https://cdn.protect.clerk.com", "https://*.client.protect.clerk.com:*");
    add("connect-src", clerk, "https://*.client.protect.clerk.com:*");
    add("frame-src", "https://challenges.cloudflare.com");
  }
  if (set(settings.VITE_COOKIEBOT_ID)) {
    add("script-src", "https://consent.cookiebot.com", "https://consentcdn.cookiebot.com");
    add("connect-src", "https://consent.cookiebot.com", "https://consentcdn.cookiebot.com");
    add("frame-src", "https://consentcdn.cookiebot.com");
  }
  if (set(settings.VITE_GTM_ID)) {
    add("script-src", "https://www.googletagmanager.com");
    add("connect-src", "https://*.google-analytics.com", "https://*.analytics.google.com", "https://www.googletagmanager.com");
  }
  // PostHog talks through the relay on the own origin (/links) unless VITE_POSTHOG_HOST names another.
  if (set(settings.VITE_POSTHOG_KEY)) {
    const posthog = originOf(settings.VITE_POSTHOG_HOST);
    add("script-src", posthog);
    add("connect-src", posthog);
  }
  add("connect-src", originOf(settings.VITE_FARO_URL), originOf(settings.VITE_SENTRY_DSN));
  if (set(settings.VITE_PUSHER_BEAMS_INSTANCE_ID)) {
    // The service worker imports Pusher's worker script; the SDK talks to the instance's host.
    add("script-src", "https://js.pusher.com");
    add("connect-src", "https://*.pushnotifications.pusher.com");
  }
  return directives;
}

/** The header value: directives in a fixed order, plus where reports go if Sentry is set. */
export function cspHeaderValue(settings: CspSettings): string {
  const parts = Object.entries(cspDirectives(settings)).map(([directive, sources]) => `${directive} ${sources.join(" ")}`);
  const reportUri = sentryReportUri(settings);
  if (reportUri) parts.push(`report-uri ${reportUri}`);
  return parts.join("; ");
}

/** The nginx snippet: `include`d in every location of nginx.conf (each location sets its own headers). */
export function cspNginxSnippet(settings: CspSettings): string {
  const value = cspHeaderValue(settings).replace(/"/g, '\\"');
  return [
    "# Written by the build (scripts/csp-header.ts) from the frontend's build settings; don't edit.",
    `add_header Content-Security-Policy-Report-Only "${value}" always;`,
    // Enforced now, unlike the policy above: no page in a frame of another site (clickjacking), no guessed types, addresses
    // to other sites without path.
    'add_header X-Frame-Options "DENY" always;',
    'add_header X-Content-Type-Options "nosniff" always;',
    'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
    "",
  ].join("\n");
}
