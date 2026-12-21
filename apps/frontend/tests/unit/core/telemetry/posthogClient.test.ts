import posthog, { type CaptureResult } from "posthog-js";
import { describe, expect, it, vi } from "vitest";

import type { PageContext } from "@/core/telemetry/analytics";
import { scrubEvent, startPostHogClient } from "@/core/telemetry/posthogClient";

vi.mock("posthog-js", () => ({ default: { init: vi.fn(), register: vi.fn() } }));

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

describe("PostHog privacy", () => {
  function result(properties: Record<string, unknown>, event = "$autocapture"): CaptureResult {
    return { uuid: "1", event, properties } as CaptureResult;
  }

  it("scrubs every address and keeps only the app's title of the page", () => {
    const scrubbed = scrubEvent(
      result({
        $current_url: `https://app.example.de/k/${SHORT_ID}-die-schatten-von-elaria?tab=notes#top`,
        $referrer: "https://app.example.de/login?redirect=/k/x",
        $pathname: `/k/${SHORT_ID}-die-schatten-von-elaria`,
        title: "Die Schatten von Elaria",
        $heatmap_data: { [`https://app.example.de/k/${SHORT_ID}-elaria?a=1`]: [{ x: 1 }] },
      }, "$pageleave"),
      appPage,
    );

    expect(scrubbed?.properties).toEqual({
      $current_url: `https://app.example.de/k/${SHORT_ID}`,
      $referrer: "https://app.example.de/login",
      $pathname: "/k/:campaign",
      title: "campaign-overview",
      $heatmap_data: { [`https://app.example.de/k/${SHORT_ID}`]: [{ x: 1 }] },
    });
  });

  it("drops the title before the first page is known and scrubs person properties", () => {
    const scrubbed = scrubEvent(
      { ...result({ title: "Elaria" }), $set_once: { $initial_current_url: "https://app.example.de/x?token=1" } },
      null,
    );

    expect(scrubbed?.properties).toEqual({});
    expect(scrubbed?.$set_once).toEqual({ $initial_current_url: "https://app.example.de/x" });
  });

  it("leaves replay snapshots to the recorder's masking", () => {
    const snapshot = result({ $snapshot_data: [{ href: "/k/x?y=1" }] }, "$snapshot");

    expect(scrubEvent(snapshot, appPage)).toBe(snapshot);
  });
});

describe("replay masking", () => {
  function recordingWith(unmasked: boolean): Record<string, unknown> {
    vi.mocked(posthog.init).mockClear();
    startPostHogClient({ key: "phc_test", host: "/links", environment: "test", release: "dev", unmasked });
    const config = vi.mocked(posthog.init).mock.calls[0]![1] as Record<string, unknown>;
    return { ...config, ...(config.session_recording as Record<string, unknown>) };
  }

  it("masks every text and input and blocks media and Clerk's forms by default", () => {
    const config = recordingWith(false);

    expect(config).toMatchObject({ mask_all_text: true, maskAllInputs: true, maskTextSelector: "*" });
    expect(config.blockSelector).toContain("img");
    expect(config.blockSelector).toContain(".cl-rootBox");
  });

  it("shows texts, inputs and pictures unmasked, never Clerk's forms", () => {
    const config = recordingWith(true);

    expect(config).toMatchObject({ mask_all_text: false, maskAllInputs: false });
    expect(config).not.toHaveProperty("maskTextSelector");
    expect(config.blockSelector).not.toContain("img");
    expect(config.blockSelector).toContain(".cl-rootBox");
  });
});
