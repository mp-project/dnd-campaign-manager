import { describe, expect, it } from "vitest";

import { centreOf, cropAround, largestSquare } from "@/modules/media/crop";

const WIDE = { width: 1600, height: 900 };
const TALL = { width: 600, height: 1200 };

describe("picture crop", () => {
  it("starts with the largest square of a picture", () => {
    expect(largestSquare(WIDE)).toBe(0.5625);
    expect(largestSquare(TALL)).toBe(1);
  });

  it("keeps the square inside the picture, whatever one asks for", () => {
    expect(cropAround(WIDE, { x: 5, y: 5 }, 0.5625)).toEqual({ x: 0.4375, y: 0, width: 0.5625 });
    expect(cropAround(TALL, { x: -1, y: 2 }, 0.5)).toEqual({ x: 0, y: 0.75, width: 0.5 });
  });

  it("stays around the same point when the side changes", () => {
    const crop = cropAround(TALL, { x: 0.5, y: 0.4 }, 0.4);
    const centre = centreOf(cropAround(TALL, centreOf(crop, TALL), 0.2), TALL);
    expect(centre.x).toBeCloseTo(0.5, 3);
    expect(centre.y).toBeCloseTo(0.4, 3);
  });

  it("never reaches beyond the picture through rounding", () => {
    for (let percent = 100; percent <= 500; percent += 5) {
      const crop = cropAround(WIDE, { x: 1, y: 1 }, (0.5625 * 100) / percent);
      expect(crop.x + crop.width).toBeLessThanOrEqual(1);
      expect(crop.width).toBeGreaterThanOrEqual(0.05);
    }
  });
});
