import { describe, expect, it } from "vitest";

import { FONT_SCALE, rootScale } from "@/core/ui/fontScale";

describe("rootScale", () => {
  it("adds the step of a wide window, gone at the largest own text size", () => {
    expect(rootScale(100, 0.125)).toBe(1.125);
    expect(rootScale(100, 0)).toBe(1);
    expect(rootScale(FONT_SCALE.max, 0.125)).toBe(1.25);
  });

  it("makes every larger text size larger", () => {
    const sizes = [];
    for (let scale = FONT_SCALE.min; scale <= FONT_SCALE.max; scale += FONT_SCALE.step) sizes.push(rootScale(scale, 0.125));
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(sizes.length);
  });
});
