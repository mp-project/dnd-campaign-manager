import { describe, expect, it } from "vitest";

import type { ApiData } from "@/core/api/client";
import type { MarketplacePackage } from "@/modules/marketplace/api";
import { packageDetailIn, packageIn, packageLanguages } from "@/modules/marketplace/language";

const listed = {
  title: "Hafen",
  summary: "Ein Hafen",
  language: "de",
  translations: { en: { title: "Harbour", summary: "A harbour" } },
} as unknown as MarketplacePackage;

const detail = {
  ...listed,
  description: "Text",
  descriptionHtml: "<p>Text</p>",
  translations: { en: { title: "Harbour", summary: "A harbour", description: "Words", descriptionHtml: "<p>Words</p>" } },
  pictures: [{ file: "npcs", name: "Wirt", translations: { en: "Innkeeper" }, url: "u", expiresInSeconds: 60 }],
  version: {
    contents: [
      {
        file: "npcs",
        names: ["Wirt"],
        translations: { en: { names: ["Innkeeper"] } },
        entries: [{ name: "Wirt", summary: "Kennt alle", descriptionHtml: "<p>Alt</p>", translations: { en: { name: "Innkeeper", summary: null, descriptionHtml: null } } }],
      },
    ],
  },
} as unknown as ApiData<"getMarketplacePackage">;

describe("a package in the viewer's language", () => {
  it("shows title and summary where translated, else the original", () => {
    expect(packageIn(listed, "en")).toMatchObject({ title: "Harbour", summary: "A harbour" });
    expect(packageIn(listed, "de")).toMatchObject({ title: "Hafen", summary: "Ein Hafen" });
    expect(packageLanguages(listed)).toEqual(["en"]);
  });

  it("names the content and its pictures in that language, keeping what the translation leaves out", () => {
    const shown = packageDetailIn(detail, "en");

    expect(shown).toMatchObject({ title: "Harbour", descriptionHtml: "<p>Words</p>" });
    expect(shown.pictures[0]?.name).toBe("Innkeeper");
    expect(shown.version.contents[0]?.names).toEqual(["Innkeeper"]);
    expect(shown.version.contents[0]?.entries[0]).toMatchObject({ name: "Innkeeper", summary: "Kennt alle", descriptionHtml: "<p>Alt</p>" });
    expect(packageDetailIn(detail, "de").version.contents[0]?.names).toEqual(["Wirt"]);
  });
});
