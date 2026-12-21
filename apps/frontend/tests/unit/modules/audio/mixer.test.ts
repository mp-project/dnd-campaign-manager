import { describe, expect, it } from "vitest";

import { clockOf, DEFAULT_MIXER, formatOf, readMixer, writeMixer } from "@/modules/audio/player/mixer";

const storage = (value: string | null) => ({ getItem: () => value });

describe("audio mixer", () => {
  it("reads the stored mixer and keeps values in range", () => {
    expect(readMixer(storage(null))).toEqual(DEFAULT_MIXER);
    expect(readMixer(storage("{broken"))).toEqual(DEFAULT_MIXER);
    expect(readMixer(storage(JSON.stringify({ master: 140, music: -3, ambience: 33.4, crossfadeSeconds: 25 })))).toEqual({
      ...DEFAULT_MIXER,
      master: 100,
      music: 0,
      ambience: 33,
      crossfadeSeconds: 10,
    });
  });

  it("writes the mixer to the browser and survives a refused storage", () => {
    const saved: Record<string, string> = {};
    writeMixer({ ...DEFAULT_MIXER, music: 20 }, { setItem: (key, value) => void (saved[key] = value) });
    expect(readMixer({ getItem: (key) => saved[key] ?? null }).music).toBe(20);
    expect(() =>
      writeMixer(DEFAULT_MIXER, {
        setItem: () => {
          throw new Error("full");
        },
      }),
    ).not.toThrow();
  });

  it("names the format of a file and shows playing times", () => {
    expect(formatOf("audio/mpeg")).toBe("mp3");
    expect(formatOf("audio/ogg")).toBe("ogg");
    expect(formatOf("application/pdf")).toBeUndefined();
    expect(clockOf(null)).toBe("0:00");
    expect(clockOf(185.7)).toBe("3:05");
    expect(clockOf(3729)).toBe("1:02:09");
  });
});
