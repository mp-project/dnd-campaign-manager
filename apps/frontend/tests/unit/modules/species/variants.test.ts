import { describe, expect, it } from "vitest";

import { variantVisibility } from "@/modules/species/variants";

describe("variantVisibility", () => {
  const released = { view: "FULL", scope: "CAMPAIGN", releasedToPlayers: true };

  it("shows a custom variant to players only with its released species", () => {
    expect(variantVisibility(released, { view: "FULL", scope: "CAMPAIGN", releasedToPlayers: true })).toBe("all");
    expect(variantVisibility({ ...released, releasedToPlayers: false }, { view: "FULL", scope: "CAMPAIGN", releasedToPlayers: true })).toBe("gm");
  });

  it("keeps a variant that doesn't go with its species with the game master", () => {
    expect(variantVisibility(released, { view: "FULL", scope: "CAMPAIGN", releasedToPlayers: false })).toBe("gm");
  });

  it("shows global variants to everybody", () => {
    expect(variantVisibility({ view: "FULL", scope: "SYSTEM" }, { view: "FULL", scope: "SYSTEM" })).toBe("all");
  });
});
