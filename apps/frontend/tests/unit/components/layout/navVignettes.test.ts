import { describe, expect, it } from "vitest";

import {
  chooseVignette,
  pageOfEntry,
  poolOf,
  SEASON_VIGNETTES,
  themeOfSection,
  VIGNETTES,
  type VignetteTheme,
} from "@/components/layout/navVignettes";

const THEMES: VignetteTheme[] = ["home", "world", "adventure", "compendium", "play", "manage"];

describe("navigation vignettes", () => {
  it("offers every part of the app at least two vignettes, so a change of part can show another", () => {
    for (const theme of THEMES) {
      expect(VIGNETTES.filter((vignette) => vignette.themes.includes(theme)).length, theme).toBeGreaterThanOrEqual(2);
    }
  });

  it("gives every vignette its own id and at least two quotes", () => {
    expect(new Set(VIGNETTES.map((vignette) => vignette.id)).size).toBe(VIGNETTES.length);
    for (const vignette of VIGNETTES) expect(vignette.quotes.length, vignette.id).toBeGreaterThanOrEqual(2);
  });

  it("prefers the vignettes naming the page and fills up with the part's", () => {
    expect(poolOf("marketplace", "home").map((vignette) => vignette.id)).toEqual(expect.arrayContaining(["market", "coast", "map"]));
    expect(poolOf("marketplace", "home").every((vignette) => vignette.pages.includes("marketplace"))).toBe(true);
    expect(poolOf("account-profile", "home").length).toBeGreaterThanOrEqual(2);
  });

  it("offers every page a vignette names at least two", () => {
    const pages = new Set(VIGNETTES.flatMap((vignette) => vignette.pages));
    for (const page of pages) expect(poolOf(page, "home").length, page).toBeGreaterThanOrEqual(2);
  });

  it("chooses from the pool and not the one shown before", () => {
    for (const theme of THEMES) {
      for (let step = 0; step < 20; step += 1) {
        const before = chooseVignette("", theme, null);
        const next = chooseVignette("", theme, before);

        expect(next.vignette.themes).toContain(theme);
        expect(next.vignette.quotes).toContain(next.quote);
        expect(next.vignette.id).not.toBe(before.vignette.id);
      }
    }
  });

  it("takes the first or last entry at the ends of the random range", () => {
    const pool = poolOf("sessions", "play");

    expect(chooseVignette("sessions", "play", null, () => 0).vignette).toBe(pool[0]);
    expect(chooseVignette("sessions", "play", null, () => 0.9999).vignette).toBe(pool.at(-1));
  });

  it("maps navigation sections to parts, the rest to home", () => {
    expect(themeOfSection("world")).toBe("world");
    expect(themeOfSection("play")).toBe("play");
    expect(themeOfSection("start")).toBe("home");
    expect(themeOfSection(null)).toBe("home");
    expect(pageOfEntry("campaign-locations")).toBe("locations");
    expect(pageOfEntry("player-locations")).toBe("locations");
    expect(pageOfEntry("marketplace")).toBe("marketplace");
  });

  it("shows only the season's own vignettes on every page while its decoration shows", () => {
    const winter = SEASON_VIGNETTES.winter.map((vignette) => vignette.id);

    expect(winter.length).toBeGreaterThanOrEqual(2);
    for (const theme of THEMES) {
      expect(poolOf("locations", theme, "winter").map((vignette) => vignette.id)).toEqual(winter);
      expect(winter).toContain(chooseVignette("locations", theme, null, Math.random, "winter").vignette.id);
    }
    for (const vignette of SEASON_VIGNETTES.winter) {
      expect(vignette.quotes.length, vignette.id).toBeGreaterThanOrEqual(2);
      expect(VIGNETTES.map((each) => each.id)).not.toContain(vignette.id);
    }
  });
});
