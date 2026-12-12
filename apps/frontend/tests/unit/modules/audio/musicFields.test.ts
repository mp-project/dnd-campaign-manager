import { describe, expect, it } from "vitest";

import { isMusicField, musicIssueKey } from "@/modules/audio/musicFields";

describe("music fields", () => {
  it("names the API's codes for music and falls back to a general text", () => {
    expect(musicIssueKey("SOUND_KIND")).toBe("audio.fieldErrors.SOUND_KIND");
    expect(musicIssueKey("REFERENCE_ARCHIVED")).toBe("audio.fieldErrors.REFERENCE_ARCHIVED");
    expect(musicIssueKey("WHATEVER")).toBe("audio.fieldErrors.rule");
    expect(isMusicField("soundAssetIds")).toBe(true);
    expect(isMusicField("name")).toBe(false);
  });
});
