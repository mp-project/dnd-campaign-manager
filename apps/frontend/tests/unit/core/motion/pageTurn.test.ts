import { describe, expect, it } from "vitest";

import { turnedPage } from "@/core/motion/effects/pageTurn";

describe("turnedPage", () => {
  it("starts with the whole page and ends with none of it left", () => {
    expect(turnedPage(800, 600, 0).rest).toEqual([
      [0, 0],
      [800, 0],
      [800, 600],
      [0, 600],
    ]);
    const end = turnedPage(800, 600, 1);
    for (const [x, y] of end.rest) expect([Math.round(x), Math.round(y)]).toEqual([800, 600]);
  });

  it("lifts the top left corner first and lays it over the rest of the page", () => {
    const { rest, back } = turnedPage(800, 600, 0.2);
    expect(rest).toContainEqual([800, 600]);
    expect(rest).not.toContainEqual([0, 0]);
    expect(back).toHaveLength(3);
    expect(back[0]![0]).toBeGreaterThan(0);
    expect(back[0]![1]).toBeGreaterThan(0);
  });
});
