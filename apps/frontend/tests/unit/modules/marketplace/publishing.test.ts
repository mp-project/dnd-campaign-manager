import { describe, expect, it } from "vitest";

import type { OwnPackage } from "@/modules/marketplace/api";
import { blankForm, bodyOf, checkStep, formAsNewVersion, formForNewVersion, formFromLibrary, publishedBefore, textsOfCampaign } from "@/modules/marketplace/publishing";

function ownPackage(labels: string[], cover = true): OwnPackage {
  return {
    id: "p1",
    kind: "CONTENT",
    title: "Hafen",
    summary: "Ein Hafen",
    language: "de",
    sourceCampaignId: "c1",
    versions: labels.map((label, index) => ({
      id: `v${index}`,
      label,
      title: "Hafen",
      summary: "Ein Hafen",
      description: "Text",
      language: "de",
      tags: ["See", "Stadt"],
      assetIds: ["a1"],
      sourceCampaignId: "c1",
      cover: cover && index === 0 ? { url: "https://cdn.example/c.webp", expiresInSeconds: 60 } : null,
    })),
  } as unknown as OwnPackage;
}

describe("publishing form", () => {
  it("starts a new version from the newest one with the next free label and the cover kept", () => {
    const form = formForNewVersion(ownPackage(["1.1", "1.0"]));

    expect(form).toMatchObject({ campaignId: "c1", kind: "CONTENT", assetIds: ["a1"], tags: "See, Stadt", label: "1.2", cover: "keep" });
    expect(formForNewVersion(ownPackage(["Erstausgabe"], false))).toMatchObject({ label: "Erstausgabe-2", cover: "none" });
  });

  it("checks each step like the API", () => {
    const form = { ...blankForm("de"), campaignId: "c1" };

    expect(checkStep("contents", form, false)).toEqual({ assetIds: "contentMissing" });
    expect(checkStep("contents", { ...form, kind: "CAMPAIGN" }, false)).toEqual({});
    expect(checkStep("details", { ...form, title: "x".repeat(121), summary: "s", license: "QUESTARIA", tags: Array.from({ length: 11 }, (_, i) => `t${i}`).join(",") }, false)).toEqual({
      title: "titleTooLong",
      tags: "tagsTooMany",
    });
  });

  it("checks and sends the texts in further languages, never one in the package's own language", () => {
    const form = { ...blankForm("de"), campaignId: "c1", assetIds: ["a1"], title: "Hafen", summary: "s", license: "QUESTARIA" as const };
    const english = { title: " Harbour ", summary: " A harbour ", description: "Text" };

    expect(checkStep("details", { ...form, translations: { en: { ...english, summary: " " } } }, false)).toEqual({ "translations.en.summary": "summaryMissing" });
    expect(checkStep("details", { ...form, translations: { de: { ...english, title: "" } } }, false)).toEqual({});
    expect(bodyOf({ ...form, translations: { en: english } }, null)).toMatchObject({ translations: { en: { title: "Harbour", summary: "A harbour", description: "Text" } } });
    expect(bodyOf({ ...form, language: "en", translations: { en: english } }, null)).toMatchObject({ translations: {} });
    expect(bodyOf({ ...form, translations: { en: english } }, null, true)).not.toHaveProperty("translations");
  });

  it("sends the cover as chosen: kept by leaving it out, none as null", () => {
    const form = { ...blankForm("de"), campaignId: "c1", assetIds: ["a1"], title: " Hafen ", summary: "s", tags: "See, See, Stadt", changelog: " neu " };

    expect(bodyOf({ ...form, cover: "keep" }, "p1")).not.toHaveProperty("coverMediaId");
    expect(bodyOf({ ...form, cover: "none" }, null)).toMatchObject({ coverMediaId: null, title: "Hafen", tags: ["See", "Stadt"] });
    expect(bodyOf({ ...form, cover: "m1" }, "p1")).toMatchObject({ coverMediaId: "m1", packageId: "p1", changelog: "neu" });
    expect(bodyOf({ ...form, kind: "CAMPAIGN", cover: "none" }, null)).toMatchObject({ assetIds: [] });
    expect(bodyOf({ ...form, cover: "none" }, null)).not.toHaveProperty("changelog");
  });

  it("saves a new library entry as private, its new versions without visibility, and publishes an entry as version 1.0", () => {
    const form = { ...blankForm("de"), campaignId: "c1", assetIds: ["a1"], title: "Hafen", summary: "s" };

    expect(bodyOf(form, null, true)).toMatchObject({ visibility: "PRIVATE" });
    expect(bodyOf(form, "p1", true)).not.toHaveProperty("visibility");
    expect(bodyOf(form, null)).not.toHaveProperty("visibility");
    expect(formFromLibrary(ownPackage(["1.3", "1.2"]))).toMatchObject({ campaignId: "c1", assetIds: ["a1"], title: "Hafen", label: "1.0", cover: "none" });
  });

  it("asks for the author's licence and whom to name, never for a library entry", () => {
    const form = { ...blankForm("de"), campaignId: "c1", assetIds: ["a1"], title: "Hafen", summary: "s" };

    expect(checkStep("details", form, false)).toEqual({ license: "licenseMissing" });
    expect(checkStep("details", form, false, true)).toEqual({});
    expect(checkStep("details", { ...form, license: "CC_BY_4_0", attribution: " " }, false)).toEqual({ attribution: "attributionMissing" });
    expect(bodyOf({ ...form, license: "CC_BY_4_0", attribution: " Lea " }, null)).toMatchObject({ license: { code: "CC_BY_4_0", attribution: "Lea" } });
    expect(bodyOf({ ...form, license: "QUESTARIA" }, null)).toMatchObject({ license: { code: "QUESTARIA", attribution: null } });
    expect(bodyOf(form, null, true)).not.toHaveProperty("license");
  });

  it("asks to confirm the rights before publishing, never for a library entry", () => {
    const form = { ...blankForm("de"), campaignId: "c1", assetIds: ["a1"], title: "Hafen", summary: "s", license: "QUESTARIA" as const };

    expect(checkStep("review", form, false)).toEqual({ rightsConfirmed: "rightsMissing" });
    expect(checkStep("details", form, false)).toEqual({});
    expect(checkStep("review", form, false, true)).toEqual({});
    expect(checkStep("review", { ...form, rightsConfirmed: true }, false)).toEqual({});
    expect(bodyOf({ ...form, rightsConfirmed: true }, null)).toMatchObject({ rightsConfirmed: true });
    expect(bodyOf(form, null)).not.toHaveProperty("rightsConfirmed");
    expect(bodyOf({ ...form, rightsConfirmed: true }, null, true)).not.toHaveProperty("rightsConfirmed");
  });

  it("takes title and short description from the campaign, as plain text within the limits", () => {
    const campaign = { kind: "CAMPAIGN" as const, name: "Salzmark", descriptionHtml: "<p>Ein <strong>Hafen</strong>.</p><p>Nebel &amp; Salz.</p>" };

    expect(textsOfCampaign(campaign)).toEqual({ title: "Salzmark", summary: "Ein Hafen. Nebel & Salz." });
    expect(textsOfCampaign({ ...campaign, descriptionHtml: null })).toEqual({ title: "Salzmark", summary: "" });
    expect(textsOfCampaign({ ...campaign, kind: "LIBRARY" })).toEqual({ title: "", summary: "" });

    const { summary } = textsOfCampaign({ ...campaign, descriptionHtml: `<p>${"Nebel ".repeat(60)}</p>` });
    expect(summary.length).toBeLessThanOrEqual(200);
    expect(summary).toMatch(/Nebel…$/);
  });

  it("finds own packages holding the chosen content or the campaign, on the same shelf only", () => {
    const harbour = { ...ownPackage(["1.0"]), visibility: "PUBLIC" } as OwnPackage;
    const saved = { ...harbour, id: "p2", visibility: "PRIVATE" } as OwnPackage;
    const whole = { ...harbour, id: "p3", kind: "CAMPAIGN", versions: [{ ...harbour.versions[0]!, assetIds: [], status: "IN_REVIEW" }] } as OwnPackage;
    const own = [harbour, saved, whole];
    const form = { ...blankForm("de"), campaignId: "c1", assetIds: ["a1", "a2"] };
    const ids = (...args: Parameters<typeof publishedBefore>) => publishedBefore(...args).map((match) => match.entry.id);

    expect(publishedBefore(own, form, false)).toEqual([{ entry: harbour, shared: 1, pending: false }]);
    expect(ids(own, form, true)).toEqual(["p2"]);
    expect(ids(own, { ...form, assetIds: ["a2"] }, false)).toEqual([]);
    expect(ids(own, { ...form, campaignId: "c2" }, false)).toEqual([]);
    expect(publishedBefore(own, { ...form, kind: "CAMPAIGN", assetIds: [] }, false)).toMatchObject([{ entry: { id: "p3" }, pending: true }]);
  });

  it("goes on as a new version with the chosen content added and the author's own texts kept", () => {
    const form = { ...blankForm("de"), campaignId: "c1", assetIds: ["a2", "a1"], title: "Salzmark", summary: "Mein Satz" };

    expect(formAsNewVersion(ownPackage(["1.0"]), form, { title: "Salzmark", summary: "" })).toMatchObject({
      assetIds: ["a1", "a2"],
      title: "Hafen",
      summary: "Mein Satz",
      description: "Text",
      label: "1.1",
    });
  });
});
