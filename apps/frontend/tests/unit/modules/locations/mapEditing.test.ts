import { describe, expect, it } from "vitest";

import type { LocationListItem } from "@/modules/locations/api";
import {
  BOARD_CARD,
  BOARD_WORLD,
  clampCard,
  clampPoint,
  mapContextOf,
  placesInside,
  pointOf,
  type PositionDraft,
  positionChangesOf,
  storedPositionsOf,
} from "@/modules/locations/mapEditing";

const place = (id: string, parentId: string | null, name = id) => ({ id, parentId, name }) as LocationListItem;
const compare = (left: string, right: string) => left.localeCompare(right);

describe("positions on a map", () => {
  const stored = storedPositionsOf({
    data: [
      { locationId: "a", view: "ATLAS", x: 0.2, y: 0.3, version: 2 },
      { locationId: "b", view: "ATLAS", x: 0.5, y: 0.5, version: 1 },
    ],
    removed: [{ locationId: "c", version: 4 }],
  } as never);

  it("shows unsaved points over the stored ones", () => {
    const draft: PositionDraft = new Map([["a", { x: 0.9, y: 0.9 }], ["b", null]]);

    expect(pointOf(stored, draft, "a")).toEqual({ x: 0.9, y: 0.9 });
    expect(pointOf(stored, draft, "b")).toBeNull();
    expect(pointOf(stored, draft, "c")).toBeNull();
  });

  it("sends only real changes, each with the version it was based on", () => {
    const draft: PositionDraft = new Map([
      ["a", { x: 0.2, y: 0.3 }],
      ["b", null],
      ["c", { x: 0.1, y: 0.1 }],
      ["d", { x: 0.4, y: 0.4 }],
    ]);

    expect(positionChangesOf(stored, draft)).toEqual([
      { locationId: "b", position: null, expectedVersion: 1 },
      { locationId: "c", position: { x: 0.1, y: 0.1 }, expectedVersion: 4 },
      { locationId: "d", position: { x: 0.4, y: 0.4 }, expectedVersion: null },
    ]);
  });

  it("keeps points inside the picture", () => {
    expect(clampPoint({ x: -0.2, y: 1.4 })).toEqual({ x: 0, y: 1 });
    expect(clampPoint({ x: 0.123456, y: 0.5 })).toEqual({ x: 0.1235, y: 0.5 });
  });

  it("keeps a card wholly on the board", () => {
    expect(clampCard({ x: 0.99, y: -1 })).toEqual({ x: 1 - BOARD_CARD.width / BOARD_WORLD.width, y: 0 });
    expect(clampCard({ x: 0.2, y: 0.99 })).toEqual({ x: 0.2, y: 1 - BOARD_CARD.height / BOARD_WORLD.height });
  });
});

describe("which map is open", () => {
  const places = [place("w", null, "Welt"), place("r", "w", "Region"), place("lone", null, "Allein"), place("s", "r", "Stadt")];

  it("opens the chosen place, else the first place at the top with places inside", () => {
    expect(mapContextOf(places, "r")?.id).toBe("r");
    expect(mapContextOf(places, "unknown")?.id).toBe("w");
    expect(mapContextOf(places, null)?.id).toBe("w");
    expect(mapContextOf([place("lone", null)], null)?.id).toBe("lone");
    expect(mapContextOf([], null)).toBeNull();
  });

  it("lists the places right inside, by name", () => {
    expect(placesInside([...places, place("a", "w", "Aue")], "w", compare).map((item) => item.id)).toEqual(["a", "r"]);
    expect(placesInside(places, null, compare).map((item) => item.id)).toEqual(["lone", "w"]);
  });
});
