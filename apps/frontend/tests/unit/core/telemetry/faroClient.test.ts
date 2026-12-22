import { afterEach, describe, expect, it, vi } from "vitest";

import { BlockAwareFetchTransport } from "@/core/telemetry/faroClient";

const item = {
  type: "log",
  payload: {
    message: "test",
    level: "info",
    timestamp: new Date().toISOString(),
    context: {},
  },
  meta: {},
} as never;

const quietLogger = {
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  prefix: "",
} as never;

function transport(fetch: () => Promise<Response>, onBlocked: () => void) {
  vi.stubGlobal("fetch", vi.fn(fetch));
  const created = new BlockAwareFetchTransport(
    {
      url: "https://collector.example/collect/test",
      retry: { initialBackoffMs: 1, maxBackoffMs: 2 },
    },
    onBlocked,
  );
  created.internalLogger = quietLogger;
  return created;
}

describe("Faro client transport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stops sending, waiting batches included, after three tries in a row go unanswered", async () => {
    const onBlocked = vi.fn();
    const blocked = transport(
      () => Promise.reject(new TypeError("Failed to fetch")),
      onBlocked,
    );

    await Promise.all([
      blocked.send([item]),
      blocked.send([item]),
      blocked.send([item]),
    ]);
    await blocked.send([item]);

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(onBlocked).toHaveBeenCalledTimes(1);
  });

  it("keeps sending when the collector answers, even with an error status", async () => {
    const onBlocked = vi.fn();
    const refusing = transport(
      () => Promise.resolve(new Response(null, { status: 400 })),
      onBlocked,
    );

    await refusing.send([item]);
    await refusing.send([item]);

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(onBlocked).not.toHaveBeenCalled();
  });
});
