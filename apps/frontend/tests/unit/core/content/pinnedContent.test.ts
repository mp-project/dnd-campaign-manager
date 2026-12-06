import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { contentPeeks, openContentPeek } from "@/core/content/contentPeek";
import { MAX_PINNED, usePinnedContent } from "@/core/content/pinnedContent";

const content = (assetId: string) => ({ assetId, assetType: "SPELL" });

describe("pinned content", () => {
  beforeEach(() => {
    sessionStorage.clear();
    setActivePinia(createPinia());
  });

  it("pins content once, closing the peek it came from", () => {
    const pins = usePinnedContent();
    pins.showCampaign("c1");
    openContentPeek({ campaignId: "c1", ...content("a") });
    pins.pin(content("a"), contentPeeks[0]!.key);
    pins.pin(content("a"));
    expect(contentPeeks).toHaveLength(0);
    expect(pins.windows.map((entry) => entry.assetId)).toEqual(["a"]);
    expect(pins.isPinned("a")).toBe(true);
  });

  it("keeps at most eight, letting the oldest minimized one go first", () => {
    const pins = usePinnedContent();
    pins.showCampaign("c1");
    for (let index = 0; index < MAX_PINNED; index++) pins.pin(content(`a${index}`));
    pins.minimize(pins.windows[3]!.key);
    pins.pin(content("new"));
    expect(pins.windows).toHaveLength(MAX_PINNED);
    expect(pins.isPinned("a3")).toBe(false);
    pins.pin(content("newer"));
    expect(pins.isPinned("a0")).toBe(false);
  });

  it("docks, floats, minimizes and collapses", () => {
    const pins = usePinnedContent();
    pins.showCampaign("c1");
    pins.pin(content("a"));
    pins.pin(content("b"));
    const [a, b] = pins.windows;
    pins.float(a!.key, { x: 10, y: 10, width: 400, height: 300 });
    expect(pins.floating.map((entry) => entry.assetId)).toEqual(["a"]);
    expect(pins.docked.map((entry) => entry.assetId)).toEqual(["b"]);
    pins.collapsed = true;
    expect(pins.atEdge.map((entry) => entry.assetId)).toEqual(["b"]);
    expect(pins.dockOpen).toBe(false);
    pins.minimize(a!.key);
    expect(pins.atEdge.map((entry) => entry.assetId)).toEqual(["a", "b"]);
    pins.restore(b!.key);
    expect(pins.collapsed).toBe(false);
    expect(pins.dockOpen).toBe(true);
  });

  it("remembers what is pinned per campaign for the session, not where it lay", async () => {
    const pins = usePinnedContent();
    pins.showCampaign("c1");
    pins.pin(content("a"));
    pins.float(pins.windows[0]!.key, { x: 1, y: 2, width: 3, height: 4 });
    await nextTick();
    pins.showCampaign("c2");
    expect(pins.windows).toHaveLength(0);

    setActivePinia(createPinia());
    const later = usePinnedContent();
    later.showCampaign("c1");
    expect(later.windows.map((entry) => ({ assetId: entry.assetId, floating: entry.floating }))).toEqual([{ assetId: "a", floating: null }]);
  });

  it("goes on without pinned windows when the stored entry is damaged", () => {
    sessionStorage.setItem("questaria.pinned.c1", "{kaputt");
    const pins = usePinnedContent();
    pins.showCampaign("c1");
    expect(pins.windows).toEqual([]);
  });
});
