import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { pageAddress, PUBLIC_PAGES } from "@/core/seo/publicPages";
import { FEATURE_OF, FEATURE_ROUTES } from "@/modules/guides/guidePages";
import { FEATURE_PAGES } from "@/modules/landing/featurePages";
import FeaturePageView from "@/modules/landing/views/FeaturePageView.vue";
import FeaturesHubView from "@/modules/landing/views/FeaturesHubView.vue";

import { mountWithApp } from "../../helpers/mount";
import { landingRouter } from "./landingApp";

async function open(view: typeof FeaturePageView | typeof FeaturesHubView, url: string, locale: string, props: Record<string, string> = {}) {
  const router = landingRouter();
  await router.push(url);
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const { wrapper } = await mountWithApp(view, { router, locale, props });
  await flushPromises();
  await vi.waitFor(
    () => {
      if (wrapper.find(".skeleton").exists()) throw new Error("showcases still loading");
    },
    { timeout: 5000 },
  );
  return { wrapper, fetchSpy };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("feature pages", () => {
  it("lists every page with its own address per language", () => {
    const addresses = FEATURE_PAGES.map((page) => {
      const listed = PUBLIC_PAGES.find((entry) => entry.name === page.route)!;
      return [pageAddress(listed, "de"), pageAddress(listed, "en")];
    });
    expect(addresses).toEqual([
      ["/funktionen/storylines", "/en/features/storylines"],
      ["/funktionen/karten", "/en/features/maps"],
      ["/funktionen/encounter", "/en/features/encounters"],
      ["/funktionen/marktplatz", "/en/features/marketplace"],
      ["/funktionen/charakterbogen", "/en/features/character-sheet"],
      ["/funktionen/sessions", "/en/features/sessions"],
    ]);
    const routes = Object.values(FEATURE_ROUTES);
    for (const area of Object.values(FEATURE_OF)) {
      for (const feature of Object.values(area)) expect(routes).toContain(FEATURE_ROUTES[feature!]);
    }
  });

  it("shows the overview with a card per page and the areas still without one", async () => {
    const { wrapper, fetchSpy } = await open(FeaturesHubView, "/funktionen", "de");
    expect(wrapper.find("h1").text()).toBe("Was Questaria für deine Runde tut");
    expect(wrapper.findAll("nav[aria-labelledby^=features-] h2").map((heading) => heading.text())).toEqual(["Vorbereiten", "Spielen"]);
    expect(wrapper.findAll("[data-track='features.hub.card']").map((card) => card.attributes("href"))).toEqual([
      "/funktionen/storylines",
      "/funktionen/karten",
      "/funktionen/encounter",
      "/funktionen/marktplatz",
      "/funktionen/charakterbogen",
      "/funktionen/sessions",
    ]);
    expect(wrapper.findAll("section[aria-labelledby=features-also] li")).toHaveLength(5);
    expect(fetchSpy).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("links the overview's cards to the English pages in English", async () => {
    const { wrapper } = await open(FeaturesHubView, "/en/features", "en");
    expect(wrapper.find("h1").text()).toBe("What Questaria does for your table");
    expect(wrapper.findAll("[data-track='features.hub.card']").map((card) => card.attributes("href"))).toContain("/en/features/maps");
    wrapper.unmount();
  });

  it("shows a page's sections, what players see, its questions and what to read on", async () => {
    const { wrapper, fetchSpy } = await open(FeaturePageView, "/funktionen/karten", "de", { feature: "maps" });
    expect(wrapper.find("h1").text()).toBe("Karten, in die deine Gruppe hineinzoomt");
    expect(wrapper.find("nav ol").text()).toContain("Funktionen");
    expect(wrapper.findAll("main h2").map((heading) => heading.text())).toEqual(
      expect.arrayContaining([
        "Ein Atlas aus deinen Karten",
        "Markierungen für alles, was zählt",
        "Orte mit Wegen und Geheimnissen",
        "So sieht es für Spieler aus",
        "Fragen",
      ]),
    );
    expect(wrapper.findAll("#faq dt")).toHaveLength(4);
    expect(wrapper.find("img[alt='Der Atlas der Nordmark mit ihren Orten']").attributes("src")).toContain("maps-atlas-de");
    expect(wrapper.findAll("[data-track='features.related']").map((link) => link.attributes("href"))).toEqual([
      "/anleitungen/kampagne-planen",
      "/anleitungen/erste-session-leiten",
      "/vorlagen/kampagnenplanung",
    ]);
    expect(fetchSpy).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("shows the English screenshots on the English page", async () => {
    const { wrapper } = await open(FeaturePageView, "/en/features/sessions", "en", { feature: "sessions" });
    expect(wrapper.find("h1").text()).toBe("From the date to the story afterwards");
    const screens = wrapper.findAll("main img[width='1600']").map((image) => image.attributes("src"));
    expect(screens).toHaveLength(3);
    expect(screens.every((src) => src?.includes("-en"))).toBe(true);
    wrapper.unmount();
  });
});
