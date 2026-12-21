import { describe, expect, it } from "vitest";

import { variantVisibility } from "@/modules/species/variants";

describe("variantVisibility", () => {
  const released = { view: "FULL", releasedToPlayers: true };

  it("shows a variant to players only with its released species", () => {
    expect(variantVisibility(released, { view: "FULL", releasedToPlayers: true })).toBe("all");
    expect(variantVisibility({ ...released, releasedToPlayers: false }, { view: "FULL", releasedToPlayers: true })).toBe("gm");
  });

  it("keeps a variant that doesn't go with its species with the game master", () => {
    expect(variantVisibility(released, { view: "FULL", releasedToPlayers: false })).toBe("gm");
  });

  it("names nobody outside the full view", () => {
    expect(variantVisibility({ view: "PLAYER" }, { view: "PLAYER" })).toBe("gm");
  });
});
