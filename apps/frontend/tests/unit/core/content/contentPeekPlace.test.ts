import { afterEach, describe, expect, it } from "vitest";
import { effectScope } from "vue";

import { closeAllContentPeeks, contentPeekPlace, contentPeeks, openContentPeek, useContentPeekPlace } from "@/core/content/contentPeek";

const peek = (assetId: string, chain: string[] = []) => ({ campaignId: "c", assetId, assetType: "NPC", chain });
const shown = () => contentPeeks.map(({ assetId, beside }) => [assetId, beside]);

describe("a page with a place for peeks", () => {
  afterEach(() => closeAllContentPeeks());

  it("shows one content at a time, with the way back to the one it was opened from", () => {
    const scope = effectScope();
    scope.run(() => useContentPeekPlace()(document.createElement("div")));
    openContentPeek(peek("a"));
    openContentPeek(peek("b", ["a"]));
    expect(shown()).toEqual([["a", true], ["b", true]]);

    openContentPeek(peek("c"));
    expect(shown()).toEqual([["c", true]]);
    scope.stop();
    expect(contentPeekPlace.value).toBeNull();
  });

  it("leaves peeks to dialogs while the place can't be used, and after the page is gone", () => {
    const scope = effectScope();
    let usable = true;
    scope.run(() => useContentPeekPlace()(document.createElement("div"), () => usable));
    openContentPeek(peek("a"));
    usable = false;
    openContentPeek(peek("b"));
    expect(shown()).toEqual([["a", true], ["b", false]]);
    scope.stop();
    openContentPeek(peek("c"));
    expect(shown().at(-1)).toEqual(["c", false]);
  });
});
