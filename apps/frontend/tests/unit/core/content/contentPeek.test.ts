import { afterEach, describe, expect, it } from "vitest";

import { ApiError } from "@/core/api/errors";
import { closeAllContentPeeks, closeContentPeek, contentGone, contentPeeks, openContentPeek } from "@/core/content/contentPeek";

const peek = (assetId: string) => ({ campaignId: "c", assetId, assetType: "FEATURE" });

describe("content peeks", () => {
  afterEach(() => closeAllContentPeeks());

  it("stacks peeks and closes the ones opened from a closed peek with it", () => {
    openContentPeek(peek("a"));
    openContentPeek(peek("b"));
    openContentPeek(peek("c"));
    expect(contentPeeks.map((entry) => entry.assetId)).toEqual(["a", "b", "c"]);

    closeContentPeek(contentPeeks[1]!.key);
    expect(contentPeeks.map((entry) => entry.assetId)).toEqual(["a"]);
  });

  it("remembers the chain a peek was opened from, ending with its own content", () => {
    openContentPeek({ ...peek("feature"), chain: ["species"] });
    openContentPeek({ ...peek("species"), chain: ["species", "feature"] });
    expect(contentPeeks.map((entry) => entry.chain)).toEqual([
      ["species", "feature"],
      // Opening content again moves it to the end, once.
      ["feature", "species"],
    ]);
  });

  it("closes them all, as a page change does", () => {
    openContentPeek(peek("a"));
    openContentPeek(peek("b"));
    closeAllContentPeeks();
    expect(contentPeeks).toHaveLength(0);
  });
});

describe("content gone", () => {
  const state = (data: unknown, error: unknown = null) => ({ data: { value: data }, error: { value: error } });
  const failure = (status: number) => new ApiError({ status, code: "NOT_FOUND", message: "x" });

  it("counts deleted and unreadable content as gone, not network or server errors", () => {
    expect(contentGone(state(null))).toBe(true);
    expect(contentGone(state({ id: "a" }, failure(404)))).toBe(true);
    expect(contentGone(state(undefined, failure(403)))).toBe(true);
    expect(contentGone(state({ id: "a" }, failure(503)))).toBe(false);
    expect(contentGone(state({ id: "a" }, new TypeError("Failed to fetch")))).toBe(false);
    expect(contentGone(state(undefined))).toBe(false);
  });
});
