import { describe, expect, it } from "vitest";

import type { OwnPackage } from "@/modules/marketplace/api";
import { blankForm, bodyOf, checkStep, formForNewVersion } from "@/modules/marketplace/publishing";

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
    expect(checkStep("details", { ...form, title: "x".repeat(121), summary: "s", tags: Array.from({ length: 11 }, (_, i) => `t${i}`).join(",") }, false)).toEqual({
      title: "titleTooLong",
      tags: "tagsTooMany",
    });
  });

  it("sends the cover as chosen: kept by leaving it out, none as null", () => {
    const form = { ...blankForm("de"), campaignId: "c1", assetIds: ["a1"], title: " Hafen ", summary: "s", tags: "See, See, Stadt", changelog: " neu " };

    expect(bodyOf({ ...form, cover: "keep" }, "p1")).not.toHaveProperty("coverMediaId");
    expect(bodyOf({ ...form, cover: "none" }, null)).toMatchObject({ coverMediaId: null, title: "Hafen", tags: ["See", "Stadt"] });
    expect(bodyOf({ ...form, cover: "m1" }, "p1")).toMatchObject({ coverMediaId: "m1", packageId: "p1", changelog: "neu" });
    expect(bodyOf({ ...form, kind: "CAMPAIGN", cover: "none" }, null)).toMatchObject({ assetIds: [] });
    expect(bodyOf({ ...form, cover: "none" }, null)).not.toHaveProperty("changelog");
  });
});
