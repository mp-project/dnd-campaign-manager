import { describe, expect, it } from "vitest";

import { pagesPerSpread, spreadCount, spreadOf } from "@/modules/game-table/book/pages";
import { angleOf, placeOnRing, turnLimit, turnToShow } from "@/modules/game-table/mobile/wheel";

describe("book pages", () => {
  it("lays two pages side by side only with room for both", () => {
    expect(pagesPerSpread(1180)).toBe(2);
    expect(pagesPerSpread(700)).toBe(1);
  });

  it("finds the spread of a page and counts the spreads", () => {
    expect([0, 1, 2, 3].map((page) => spreadOf(page, 2))).toEqual([0, 0, 1, 1]);
    expect(spreadOf(3, 1)).toBe(3);
    expect(spreadCount(5, 2)).toBe(3);
    expect(spreadCount(0, 2)).toBe(1);
  });
});

describe("wheel", () => {
  const ring = { radius: 276, step: 15.5 };

  it("shows everything without turning while it fits", () => {
    expect(turnLimit(6, ring.step)).toBe(0);
    for (let index = 0; index < 6; index++) expect(placeOnRing(index, { ...ring, turned: 0 }).visible).toBe(true);
  });

  it("turns until the last entry is in sight and no further", () => {
    const limit = turnLimit(12, ring.step);
    expect(placeOnRing(11, { ...ring, turned: 0 }).visible).toBe(false);
    expect(placeOnRing(11, { ...ring, turned: limit }).visible).toBe(true);
    expect(placeOnRing(0, { ...ring, turned: limit }).visible).toBe(false);
    expect(turnToShow(11, ring.step, 0, 12)).toBeCloseTo(limit);
    expect(turnToShow(0, ring.step, limit, 12)).toBe(0);
    expect(turnToShow(2, ring.step, 0, 12)).toBe(0);
  });

  it("places entries up and left of the button, where a pointer has the same angle", () => {
    const { x, y } = placeOnRing(2, { ...ring, turned: 0 });
    expect(x).toBeLessThan(0);
    expect(y).toBeLessThan(0);
    expect(angleOf(x, y)).toBeCloseTo(87 - 2 * ring.step);
  });
});
