import { describe, expect, it } from "vitest";

import { distinctNames, placeName, tavernName } from "@/modules/guides/tools/names";

const fixed = (value: number) => () => value;

describe("names of taverns and places", () => {
  it("agrees German tavern names with the noun's gender", () => {
    for (let step = 0; step < 50; step += 1) {
      const name = tavernName("de", fixed(step / 50));
      expect(name).toMatch(/^(Zum|Zur) \S+en \S+$/);
    }
  });

  it("names English taverns and places in English", () => {
    expect(tavernName("en", fixed(0))).toMatch(/^The \S+ \S+$/);
    expect(placeName("en", fixed(0))).toBe("Thornwick");
    expect(placeName("de", fixed(0))).toBe("Dornbach");
  });

  it("gives different names only", () => {
    const names = distinctNames(10, () => placeName("de", Math.random));
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBe(10);
  });
});
