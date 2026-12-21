import { describe, expect, it } from "vitest";

import { fitsIn, narrowTree, toTree, withInside } from "@/modules/locations/model";

const place = (id: string, name: string, parentId: string | null = null) => ({ id, name, parentId });

const PLACES = [
  place("inn", "Zum Kupferkrug", "city"),
  place("world", "Elaria"),
  place("city", "Grauhafen", "region"),
  place("region", "Nordmark", "world"),
  place("tower", "Alter Turm", "region"),
  place("other", "Abseits"),
];

describe("location tree", () => {
  it("puts every place right after the one it lies in, siblings by name", () => {
    expect(toTree(PLACES).map((row) => [row.id, row.depth, row.hasChildren])).toEqual([
      ["other", 0, false],
      ["world", 0, true],
      ["region", 1, true],
      ["tower", 2, false],
      ["city", 2, true],
      ["inn", 3, false],
    ]);
  });

  it("puts a place whose parent isn't listed at the top", () => {
    expect(toTree([place("inn", "Zum Kupferkrug", "city")]).map((row) => [row.id, row.depth])).toEqual([["inn", 0]]);
  });

  it("keeps the places above a match, marked as context", () => {
    const narrowed = narrowTree(PLACES, (row) => row.id === "inn");
    expect(Object.fromEntries(narrowed.map((row) => [row.id, row.context]))).toEqual({
      inn: false,
      world: true,
      city: true,
      region: true,
    });
  });

  it("lets a site lie in a district and keeps a place out of the places inside it", () => {
    expect(fitsIn("SITE", "DISTRICT")).toBe(true);
    expect(fitsIn("CAVE", "DISTRICT")).toBe(false);
    const places = [place("quarter", "Viertel", "city"), place("well", "Brunnen", "quarter"), place("city", "Grauhafen", null)];
    expect([...withInside(places, "quarter")].sort()).toEqual(["quarter", "well"]);
  });
});
