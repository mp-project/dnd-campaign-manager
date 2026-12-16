import { describe, expect, it } from "vitest";

import {
  clerkFrontendApi,
  cspDirectives,
  cspHeaderValue,
  cspNginxSnippet,
  originOf,
  sentryReportUri,
} from "@/core/security/contentSecurityPolicy";

/** A publishable key as Clerk writes it: base64 of "<host>$", without the padding. */
const clerkKey = (host: string) => `pk_live_${btoa(`${host}$`).replace(/=+$/, "")}`;

describe("content security policy", () => {
  it("allows only the own origin without any service", () => {
    const directives = cspDirectives({ VITE_API_BASE_URL: "/api/v1" });
    expect(directives["script-src"]).toEqual(["'self'"]);
    expect(directives["connect-src"]).toEqual(["'self'"]);
    expect(directives["frame-ancestors"]).toEqual(["'none'"]);
    expect(directives["object-src"]).toEqual(["'none'"]);
  });

  it("takes pictures from any https host, since the backend hands out where media lives", () => {
    expect(cspDirectives({})["img-src"]).toEqual(["'self'", "data:", "blob:", "https:"]);
    expect(cspDirectives({})["media-src"]).toEqual(["'self'", "blob:", "https:"]);
  });

  it("allows the API and its realtime gateway on another host", () => {
    const directives = cspDirectives({ VITE_API_BASE_URL: "https://api.questaria.de/api/v1" });
    expect(directives["connect-src"]).toEqual(["'self'", "https://api.questaria.de", "wss://api.questaria.de"]);
  });

  it("adds each service only when the build turned it on", () => {
    const directives = cspDirectives({
      VITE_CLERK_PUBLISHABLE_KEY: clerkKey("clerk.questaria.de"),
      VITE_COOKIEBOT_ID: "id",
      VITE_GTM_ID: "GTM-X",
      VITE_POSTHOG_KEY: "key",
      VITE_FARO_URL: "https://faro.example.net/collect/abc",
      VITE_SENTRY_DSN: "https://k@o1.ingest.de.sentry.io/42",
      VITE_PUSHER_BEAMS_INSTANCE_ID: "beams",
    });
    expect(directives["script-src"]).toEqual(
      expect.arrayContaining([
        "https://clerk.questaria.de",
        "https://cdn.protect.clerk.com",
        "https://*.client.protect.clerk.com:*",
        "https://consent.cookiebot.com",
        "https://www.googletagmanager.com",
        "https://js.pusher.com",
      ]),
    );
    expect(directives["connect-src"]).toEqual(
      expect.arrayContaining(["https://clerk.questaria.de", "https://*.client.protect.clerk.com:*", "https://faro.example.net", "https://o1.ingest.de.sentry.io", "https://*.pushnotifications.pusher.com"]),
    );
    // PostHog without its own host talks through the relay on the own origin.
    expect(directives["connect-src"].some((source) => source.includes("posthog"))).toBe(false);
  });

  it("names a PostHog host set on purpose", () => {
    const directives = cspDirectives({ VITE_POSTHOG_KEY: "key", VITE_POSTHOG_HOST: "https://eu.i.posthog.com" });
    expect(directives["connect-src"]).toContain("https://eu.i.posthog.com");
  });

  it("reads Clerk's host from the publishable key and ignores broken keys", () => {
    expect(clerkFrontendApi(clerkKey("clerk.questaria.de"))).toBe("https://clerk.questaria.de");
    // Keys of every length, as Clerk writes them (unpadded) or padded.
    expect(clerkFrontendApi(clerkKey("a.clerk.accounts.dev"))).toBe("https://a.clerk.accounts.dev");
    expect(clerkFrontendApi(clerkKey("ab.clerk.accounts.dev"))).toBe("https://ab.clerk.accounts.dev");
    expect(clerkFrontendApi(`pk_test_${btoa("ab.clerk.accounts.dev$")}`)).toBe("https://ab.clerk.accounts.dev");
    expect(clerkFrontendApi("pk_live_not*base64")).toBeNull();
    expect(clerkFrontendApi(undefined)).toBeNull();
  });

  it("sends reports to Sentry's security endpoint with environment and release", () => {
    expect(
      sentryReportUri({ VITE_SENTRY_DSN: "https://pub@o1.ingest.de.sentry.io/42", VITE_APP_ENV: "production", VITE_APP_RELEASE: "abc" }),
    ).toBe("https://o1.ingest.de.sentry.io/api/42/security/?sentry_key=pub&sentry_environment=production&sentry_release=abc");
    expect(sentryReportUri({ VITE_SENTRY_DSN: "not a dsn" })).toBeNull();
    expect(cspHeaderValue({})).not.toContain("report-uri");
  });

  it("writes an nginx line that only reports", () => {
    const snippet = cspNginxSnippet({ VITE_SENTRY_DSN: "https://pub@o1.ingest.de.sentry.io/42" });
    expect(snippet).toMatch(/^add_header Content-Security-Policy-Report-Only "default-src 'self'; .*report-uri https:\/\/o1\.ingest\.de\.sentry\.io\/api\/42\/security\/\?sentry_key=pub" always;$/m);
    expect(snippet).toContain('add_header X-Frame-Options "DENY" always;');
    expect(snippet).toContain('add_header X-Content-Type-Options "nosniff" always;');
    expect(snippet).toContain('add_header Referrer-Policy "strict-origin-when-cross-origin" always;');
  });

  it("takes only web addresses as origins", () => {
    expect(originOf("/links")).toBeNull();
    expect(originOf("javascript:alert(1)")).toBeNull();
    expect(originOf("https://a.example/path?q")).toBe("https://a.example");
  });
});
