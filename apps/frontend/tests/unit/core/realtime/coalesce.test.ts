import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { coalesceInvalidates, REST_MS } from "@/core/realtime/coalesce";

const message = (campaignId: string, ids?: string[]) => ({ resource: "spells" as const, campaignId, ...(ids ? { ids } : {}) });

describe("coalesceInvalidates", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("handles the first change at once and a burst after it together", () => {
    const handle = vi.fn();
    const changes = coalesceInvalidates(handle, () => 0);

    changes.receive(message("a", ["1"]));
    vi.advanceTimersByTime(0);
    expect(handle).toHaveBeenCalledTimes(1);

    for (const id of ["2", "3", "3"]) changes.receive(message("a", [id]));
    changes.receive(message("b"));
    vi.advanceTimersByTime(REST_MS);
    expect(handle.mock.calls.slice(1)).toEqual([[message("b")], [message("a", ["2", "3"])]]);

    vi.advanceTimersByTime(REST_MS);
    changes.receive(message("a"));
    vi.advanceTimersByTime(0);
    expect(handle).toHaveBeenCalledTimes(4);
  });

  it("means everything once one change does, and drops what waits when stopped", () => {
    const handle = vi.fn();
    const changes = coalesceInvalidates(handle, () => 100);

    changes.receive(message("a", ["1"]));
    changes.receive(message("a"));
    vi.advanceTimersByTime(100);
    expect(handle).toHaveBeenCalledExactlyOnceWith(message("a"));

    changes.receive(message("a"));
    changes.stop();
    vi.advanceTimersByTime(REST_MS * 2);
    expect(handle).toHaveBeenCalledTimes(1);
  });
});
