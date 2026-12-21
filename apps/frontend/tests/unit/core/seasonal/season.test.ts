import { QueryClient } from "@tanstack/vue-query";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.fn();

vi.mock("@/core/api/client", () => ({
  api: { GET: (...args: unknown[]) => get(...args) },
  unwrap: async (request: Promise<{ data?: unknown; error?: unknown }>) => {
    const { data, error } = await request;
    if (error) throw error;
    return data;
  },
}));

async function load() {
  vi.resetModules();
  return import("@/core/seasonal/season");
}

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe("seasonal decoration", () => {
  beforeEach(() => {
    localStorage.clear();
    get.mockReset();
    delete document.documentElement.dataset.season;
    document.head.innerHTML = '<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">';
  });

  afterEach(() => {
    delete (window as { __QUESTARIA_PRERENDER__?: boolean }).__QUESTARIA_PRERENDER__;
  });

  it("shows the season the site runs and marks <html> with it", async () => {
    get.mockResolvedValue({ data: { theme: "WINTER" } });
    const { startSeason, useSeason } = await load();

    startSeason(client());

    await vi.waitFor(() => expect(useSeason().value).toBe("winter"));
    await nextTick();
    expect(document.documentElement.dataset.season).toBe("winter");
    expect(get).toHaveBeenCalledWith("/api/v1/seasonal-theme");
  });

  it("shows nothing while the account switched it off, and remembers that for the public pages", async () => {
    get.mockResolvedValue({ data: { theme: "WINTER" } });
    const { setUserSeasonalDecor, startSeason, useSeason } = await load();

    startSeason(client());
    await vi.waitFor(() => expect(useSeason().value).toBe("winter"));
    setUserSeasonalDecor(false);
    await nextTick();

    expect(useSeason().value).toBeNull();
    expect(document.documentElement.dataset.season).toBeUndefined();
    expect(localStorage.getItem("questaria.seasonalDecor")).toBe("0");

    const reloaded = await load();
    reloaded.startSeason(client());
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(reloaded.useSeason().value).toBeNull();
  });

  it("shows nothing when the site runs none or the answer fails", async () => {
    get.mockResolvedValue({ data: { theme: null } });
    const first = await load();
    first.startSeason(client());
    await vi.waitFor(() => expect(get).toHaveBeenCalled());
    expect(first.useSeason().value).toBeNull();

    get.mockResolvedValue({ error: { status: 503 } });
    const second = await load();
    second.startSeason(client());
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(second.useSeason().value).toBeNull();
  });

  it("never asks while prerendering", async () => {
    (window as { __QUESTARIA_PRERENDER__?: boolean }).__QUESTARIA_PRERENDER__ = true;
    const { startSeason } = await load();

    startSeason(client());
    await nextTick();

    expect(get).not.toHaveBeenCalled();
  });

  it("puts the season's icons and pictures up while it shows and the usual ones back after", async () => {
    get.mockResolvedValue({ data: { theme: "WINTER" } });
    const { setUserSeasonalDecor, startSeason } = await load();
    const { useSeasonalArt } = await import("@/core/seasonal/art");
    const art = useSeasonalArt();
    const icons = () => [...document.head.querySelectorAll("link")].map((link) => link.getAttribute("href"));

    startSeason(client());

    await vi.waitFor(() => expect(icons()).toEqual(["/seasonal/winter/favicon.svg", "/seasonal/winter/apple-touch-icon.png"]));
    expect(art("heroDragon", "/usual.webp")).not.toBe("/usual.webp");

    setUserSeasonalDecor(false);
    await nextTick();

    expect(icons()).toEqual(["/favicon.svg", "/apple-touch-icon.png"]);
    expect(art("heroDragon", "/usual.webp")).toBe("/usual.webp");
  });
});
