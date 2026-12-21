import { describe, expect, it } from "vitest";

import { FAN_SIZE, fanPages, fanPlace } from "@/components/layout/quarterFan";

describe("quarter fan", () => {
  it("puts five entries on a page and starts every group on a page of its own", () => {
    expect(fanPages([1, 2, 3, 4, 5, 6], [7])).toEqual([[1, 2, 3, 4, 5], [6], [7]]);
    expect(fanPages([1, 2, 3, 4, 5])).toEqual([[1, 2, 3, 4, 5]]);
    expect(fanPages([], [])).toEqual([]);
  });

  it("spreads the places from the left up to straight above, far enough apart to tap", () => {
    const places = Array.from({ length: FAN_SIZE }, (_, index) => fanPlace(index, 150));
    expect(places[0]!.x).toBeLessThan(-140);
    expect(places.at(-1)).toEqual({ x: -0, y: -150 });
    places.slice(1).forEach((place, index) => {
      expect(Math.hypot(place.x - places[index]!.x, place.y - places[index]!.y)).toBeGreaterThanOrEqual(50);
    });
  });
});
