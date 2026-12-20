import { QueryClient } from "@tanstack/vue-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/core/api/errors";
import * as api from "@/modules/content-frame/api";
import { contentGone } from "@/modules/content-frame/frame";
import { contentFrameQuery, keepContentLicense } from "@/modules/content-frame/queries";
import { mediaLinkQuery } from "@/modules/media/queries";

const link = (variant: "thumbnail" | "display") => ({
  mediaId: "m",
  url: `/${variant}`,
  expiresAt: "2026-12-20T12:00:00.000Z",
  expiresInSeconds: 900,
  mimeType: "image/webp",
  variant,
});
const license = { assetId: "a", assetVersion: 1, license: null, language: "de", translations: [], editable: true };
const frame = {
  assetId: "a",
  name: "Rovan",
  license,
  cover: { assetId: "a", mediaId: "m", altText: null, crop: null, links: [link("thumbnail"), link("display")] },
} as unknown as api.ContentFrame;

describe("content frame", () => {
  afterEach(() => vi.restoreAllMocks());

  it("puts the cover's links where its image looks for them", async () => {
    vi.spyOn(api, "getContentFrame").mockResolvedValue(frame);
    const client = new QueryClient();
    await client.fetchQuery(contentFrameQuery("c", "a"));

    const { url, mediaId, mimeType, expiresAt, expiresInSeconds } = link("display");
    expect(client.getQueryData(mediaLinkQuery("c", "m", "display").queryKey)).toEqual({ url, mediaId, mimeType, expiresAt, expiresInSeconds });
    expect(client.getQueryData(mediaLinkQuery("c", "m", "thumbnail").queryKey)?.url).toBe("/thumbnail");
  });

  it("shows a saved licence at once and leaves the rest", () => {
    const client = new QueryClient();
    const key = contentFrameQuery("c", "a").queryKey;
    keepContentLicense(client, "c", frame.license);
    expect(client.getQueryData(key)).toBeUndefined();

    client.setQueryData(key, frame);
    keepContentLicense(client, "c", { ...frame.license, assetVersion: 2 });
    expect(client.getQueryData(key)).toMatchObject({ name: "Rovan", license: { assetVersion: 2 } });
  });

  it("counts deleted and unreadable content as gone, not network or server errors", () => {
    const failure = (status: number) => new ApiError({ status, code: "NOT_FOUND", message: "x" });
    expect(contentGone(failure(404))).toBe(true);
    expect(contentGone(failure(403))).toBe(true);
    expect(contentGone(failure(503))).toBe(false);
    expect(contentGone(new TypeError("Failed to fetch"))).toBe(false);
    expect(contentGone(null)).toBe(false);
  });
});
