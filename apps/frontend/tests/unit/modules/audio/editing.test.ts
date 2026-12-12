import { describe, expect, it } from "vitest";

import { blankPlaylistForm, blankSoundForm, changesOf, checkAudioForm, createBodyOf } from "@/modules/audio/editing";
import { movedOrder, titleOfFileName } from "@/modules/audio/tracks";

describe("audio editing", () => {
  it("starts a sound by its tab: ambience loops, an effect plays once", () => {
    expect(blankSoundForm("AMBIENCE")).toMatchObject({ kind: "AMBIENCE", loop: true, volume: 80 });
    expect(blankSoundForm("EFFECT")).toMatchObject({ kind: "EFFECT", loop: false });
  });

  it("creates without empty values and updates only what changed", () => {
    const form = { ...blankPlaylistForm(), name: "  Hafen  ", mood: "COMBAT" as const };
    expect(createBodyOf(form)).toEqual({ name: "Hafen", status: "ACTIVE", mood: "COMBAT" });
    expect(changesOf({ ...form, summary: " Abends " }, form)).toEqual({ summary: "Abends" });
    expect(changesOf(form, form)).toEqual({});
  });

  it("checks name, summary and volume like the API", () => {
    expect(checkAudioForm(blankPlaylistForm()).get("name")).toEqual({ key: "nameRequired" });
    const long = { ...blankSoundForm("EFFECT"), name: "x".repeat(201), summary: "y".repeat(501), volume: 101 };
    const issues = checkAudioForm(long);
    expect(issues.get("name")?.key).toBe("tooLong");
    expect(issues.get("summary")?.key).toBe("tooLong");
    expect(issues.get("volume")?.key).toBe("volume");
    expect(checkAudioForm({ ...blankSoundForm("EFFECT"), name: "Tür" }).size).toBe(0);
  });
});

describe("tracks", () => {
  it("names a track after its file without the ending", () => {
    expect(titleOfFileName("Morgen am Kai.mp3")).toBe("Morgen am Kai");
    expect(titleOfFileName(".ogg")).toBe(".ogg");
    expect(titleOfFileName(`${"a".repeat(200)}.wav`)).toHaveLength(160);
  });

  it("moves a track within its bounds", () => {
    expect(movedOrder(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(movedOrder(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(movedOrder(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });
});
