import { describe, expect, it, vi } from "vitest";

const { init } = vi.hoisted(() => ({ init: vi.fn() }));

vi.mock("@sentry/vue", () => ({
  init,
  addBreadcrumb: vi.fn(),
  breadcrumbsIntegration: vi.fn(() => ({ name: "Breadcrumbs", own: true })),
  captureException: vi.fn(),
  setUser: vi.fn(),
  withScope: vi.fn(),
  logger: {},
  makeFetchTransport: vi.fn(),
}));

import {
  blockAwareTransport,
  scrubSentryBreadcrumb,
  startSentryClient,
} from "@/core/telemetry/sentryClient";

type TransportOptions = Parameters<
  Parameters<typeof blockAwareTransport>[0]
>[0];
type Envelope = Parameters<
  ReturnType<Parameters<typeof blockAwareTransport>[0]>["send"]
>[0];

function fakeTransport(answers: ("ok" | "blocked")[]) {
  const send = vi.fn(() =>
    answers.shift() === "ok"
      ? Promise.resolve({ statusCode: 200 })
      : Promise.reject(new TypeError("Failed to fetch")),
  );
  return {
    send,
    make: () => ({ send, flush: vi.fn(() => Promise.resolve(true)) }),
  };
}

const envelope = [{}, []] as unknown as Envelope;
const options = {} as TransportOptions;

describe("Sentry client", () => {
  it("leaves out the integrations whose errors reach Sentry through reportError", () => {
    startSentryClient({
      dsn: "https://key@example.ingest.sentry.io/1",
      environment: "test",
      release: "test",
      replaySessionSampleRate: 0,
      replayOnErrorSampleRate: 0,
    });

    const { integrations } = init.mock.calls[0]![0] as {
      integrations: (defaults: { name: string }[]) => { name: string }[];
    };
    const names = [
      "GlobalHandlers",
      "Console",
      "Vue",
      "Breadcrumbs",
      "Dedupe",
    ].map((name) => ({ name }));

    const kept = integrations(names);
    expect(kept.map(({ name }) => name)).toEqual(["Dedupe", "Breadcrumbs"]);
    // Sentry's own breadcrumbs are replaced by ones naming clicked elements by `data-track`.
    expect(kept[1]).toMatchObject({ own: true });
  });

  it("drops labels, titles, alt texts and names from click breadcrumbs, and slugs from addresses", () => {
    const click = scrubSentryBreadcrumb({
      category: "ui.click",
      message:
        'div.pinned > button.icon[data-track="pin.open"][aria-label="Fenster „Graf Varen“ öffnen"][type="button"][title="Graf Varen"]',
    });
    expect(click.message).toBe(
      'div.pinned > button.icon[data-track="pin.open"][type="button"]',
    );

    const navigation = scrubSentryBreadcrumb({
      category: "navigation",
      data: { to: "/k/2FpyDRzgdfhdJBMSuezPgH-elaria/welt?x=1" },
    } as { category: string; data: { to: string } });
    expect(navigation.data.to).toBe("/k/2FpyDRzgdfhdJBMSuezPgH/welt");
  });

  it("stops sending after the first send and two retries go unanswered, and says so once", async () => {
    const inner = fakeTransport(["blocked", "blocked", "blocked", "ok"]);
    const onBlocked = vi.fn();
    const transport = blockAwareTransport(inner.make, onBlocked)(options);

    for (let attempt = 0; attempt < 3; attempt += 1)
      await expect(transport.send(envelope)).rejects.toThrow();
    await expect(transport.send(envelope)).resolves.toEqual({});
    await transport.send(envelope);

    expect(inner.send).toHaveBeenCalledTimes(3);
    expect(onBlocked).toHaveBeenCalledTimes(1);
  });

  it("starts counting again after any answer", async () => {
    const inner = fakeTransport([
      "blocked",
      "blocked",
      "ok",
      "blocked",
      "blocked",
      "ok",
    ]);
    const onBlocked = vi.fn();
    const transport = blockAwareTransport(inner.make, onBlocked)(options);

    for (let attempt = 0; attempt < 6; attempt += 1)
      await Promise.resolve(transport.send(envelope)).catch(() => undefined);

    expect(inner.send).toHaveBeenCalledTimes(6);
    expect(onBlocked).not.toHaveBeenCalled();
  });
});
