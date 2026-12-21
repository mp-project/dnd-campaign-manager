import { QueryClient } from "@tanstack/vue-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PageContext } from "@/core/telemetry/analytics";

type ConsentListener = (statistics: boolean) => void;

const consent = vi.hoisted(() => ({
  listeners: [] as ConsentListener[],
  declined: [] as (() => void)[],
}));

const client = vi.hoisted(() => ({
  start: vi.fn(),
  capture: vi.fn(),
  identify: vi.fn(),
  stop: vi.fn(),
}));

vi.mock("@/core/consent/consent", () => ({
  onStatisticsConsent: (listener: ConsentListener) => {
    consent.listeners.push(listener);
    listener(false);
    return () => undefined;
  },
  onStatisticsDeclined: (listener: () => void) => {
    consent.declined.push(listener);
    return () => undefined;
  },
}));

vi.mock("@/core/telemetry/posthogClient", () => ({
  startPostHogClient: (options: unknown) => {
    client.start(options);
    return { capture: client.capture, identify: client.identify, stop: client.stop };
  },
}));

const SHORT_ID = "7xKXtg2CW87d97TXJSDpbD";

const appPage: PageContext = {
  page_location: `https://app.example.de/k/${SHORT_ID}`,
  page_referrer: undefined,
  page_title: "campaign-overview",
  page_path: `/k/${SHORT_ID}`,
  page_pattern: "/k/:campaign",
  page_name: "campaign-overview",
  page_type: "app",
  language: "de",
};

function grant(statistics: boolean): void {
  for (const listener of consent.listeners) listener(statistics);
}

describe("PostHog", () => {
  beforeEach(() => {
    consent.listeners.length = 0;
    consent.declined.length = 0;
    vi.clearAllMocks();
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
    vi.stubEnv("VITE_POSTHOG_HOST", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function start() {
    vi.resetModules();
    const { installPostHog } = await import("@/core/telemetry/posthog");
    return installPostHog(new QueryClient());
  }

  it("does nothing without a key", async () => {
    vi.stubEnv("VITE_POSTHOG_KEY", "");

    expect(await start()).toBeNull();
    expect(consent.listeners).toHaveLength(0);
  });

  it("loads nothing and sends nothing without consent", async () => {
    const sink = (await start())!;
    sink("page_view", {}, appPage);
    await Promise.resolve();

    expect(client.start).not.toHaveBeenCalled();
    expect(client.capture).not.toHaveBeenCalled();
  });

  it("starts through the relay with consent and sends what came before it loaded", async () => {
    const sink = (await start())!;
    grant(true);
    sink("page_view", {}, appPage);

    await vi.waitFor(() => expect(client.start).toHaveBeenCalledTimes(1));
    expect(client.start).toHaveBeenCalledWith(expect.objectContaining({ key: "phc_test", host: "/links" }));
    expect(client.capture).toHaveBeenCalledWith("page_view", {}, appPage);
    expect(client.identify).toHaveBeenCalledWith(null);
  });

  it("stops when the consent is withdrawn", async () => {
    await start();
    grant(true);
    await vi.waitFor(() => expect(client.start).toHaveBeenCalled());
    grant(false);

    expect(client.stop).toHaveBeenCalled();
  });

  it("removes PostHog's cookies and storage when statistics are declined", async () => {
    await start();
    document.cookie = "ph_phc_test_posthog=%7B%7D; path=/";
    document.cookie = "questaria=keep; path=/";
    window.localStorage.setItem("ph_phc_test_posthog", "{}");
    window.localStorage.setItem("__ph_opt_in_out_phc_test", "0");
    window.localStorage.setItem("questaria.keep", "1");
    window.sessionStorage.setItem("ph_phc_test_window_id", "x");

    for (const listener of consent.declined) listener();

    expect(document.cookie).not.toContain("ph_");
    expect(document.cookie).toContain("questaria=keep");
    expect(window.localStorage.getItem("ph_phc_test_posthog")).toBeNull();
    expect(window.localStorage.getItem("__ph_opt_in_out_phc_test")).toBeNull();
    expect(window.localStorage.getItem("questaria.keep")).toBe("1");
    expect(window.sessionStorage.getItem("ph_phc_test_window_id")).toBeNull();
    document.cookie = "questaria=; Max-Age=0; path=/";
    window.localStorage.clear();
  });
});
