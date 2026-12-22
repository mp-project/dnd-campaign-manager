import { afterEach, describe, expect, it, vi } from "vitest";

import { gsap } from "@/core/motion/gsap";

import { open } from "./landingApp";

// Its own file because the scenes run ten times faster here: GSAP must not run on fake timers
// (it reads its own clock), and its global time scale can't be turned back without stalling the
// animations of later tests in the same file.
gsap.globalTimeline.timeScale(10);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("landing page storyline board", () => {
  it("rides over the storyline board scene by scene, on the route the visitor chooses", { timeout: 20000 }, async () => {
    vi.stubEnv("VITE_DEMO_URL", "https://demo.example.com/");
    const { wrapper } = await open();
    const article = wrapper.find("article[aria-labelledby=landing-feature-storylines]");
    // At first the whole board with a hint, no scene. The board is drawn live: its cards, not a picture.
    expect(article.text()).toContain("zwei Routen durch die Festung und zwei mögliche Enden");
    const board = article.find("[role=img]");
    expect(board.findAll("article").map((card) => card.find("h3").text())).toContain("Am alten Tor");
    expect(board.findAll(".is-lit, .is-current")).toHaveLength(0);
    const steps = () => article.findAll("ol button");
    expect(steps().map((step) => step.text())).toEqual([
      "1Spuren im Nebel",
      "2Die Wache bestechen",
      "3Am alten Tor",
      "4Torwache",
      "5Licht über Grauhafen",
    ]);
    await steps()[2]!.trigger("click");
    expect(steps()[2]!.attributes("aria-current")).toBe("step");
    expect(article.text()).toContain("Szene 3 von 5 · Offizieller Weg");
    // Once the camera arrived, the lines of the way get thicker and the gold runs along them,
    // one after the other; the section lights up when the gold reached it.
    await vi.waitFor(() => expect(board.findAll("path.line.is-lit")).not.toHaveLength(0), { timeout: 3000 });
    await vi.waitFor(() => expect(board.find(".is-current h3").text()).toBe("Am alten Tor"), { timeout: 9000 });
    await article.findAll("[role=radio]")[1]!.trigger("click");
    expect(steps().map((step) => step.text())).toContain("4Das versiegelte Gewölbe");
    expect(steps().map((step) => step.text())).toContain("5Der Nebel bleibt");
    expect(steps()[0]!.attributes("aria-current")).toBe("step");
    expect(article.text()).toContain("Szene 1 von 5 · Geheimer Zugang");
    // The stage leads nowhere itself; the demo link sits below it, after the way to the feature page.
    expect(article.find("a").attributes("href")).toBe("/funktionen/storylines");
    expect(article.findAll("a")[1]!.attributes("href")).toBe(
      "https://demo.example.com/#/kampagne/abenteuer/storylines/schatten-elaria/akt",
    );
    wrapper.unmount();
  });

});
