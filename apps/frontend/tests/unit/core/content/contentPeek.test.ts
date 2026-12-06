import { afterEach, describe, expect, it } from "vitest";

import { closeAllContentPeeks, closeContentPeek, contentPeeks, openContentPeek } from "@/core/content/contentPeek";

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

  it("closes them all, as a page change does", () => {
    openContentPeek(peek("a"));
    openContentPeek(peek("b"));
    closeAllContentPeeks();
    expect(contentPeeks).toHaveLength(0);
  });
});
