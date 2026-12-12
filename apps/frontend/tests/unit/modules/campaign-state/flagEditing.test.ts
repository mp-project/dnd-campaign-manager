import { describe, expect, it } from "vitest";

import { checkFlag, createFlagBodyOf, flagChangesOf, flagUsagesOf } from "@/modules/campaign-state/flagEditing";

describe("story flag form", () => {
  it("needs a name that no other flag has, regardless of case", () => {
    expect(checkFlag({ name: "  ", description: "" })).toEqual({ name: "required" });
    expect(checkFlag({ name: "Leuchtturm brennt", description: "" }, ["leuchtturm BRENNT"])).toEqual({ name: "taken" });
    expect(checkFlag({ name: "x".repeat(121), description: "y".repeat(501) })).toEqual({ name: "tooLong", description: "tooLong" });
    expect(checkFlag({ name: "Neu", description: "" }, ["Alt"])).toEqual({});
  });

  it("sends a new flag trimmed, without an empty description", () => {
    expect(createFlagBodyOf({ name: " Tor offen ", description: " " })).toEqual({ name: "Tor offen" });
  });

  it("sends only what changed, a cleared description as null", () => {
    const stored = { name: "Tor offen", description: "Das Nordtor" };
    expect(flagChangesOf(stored, stored, 3)).toBeNull();
    expect(flagChangesOf({ name: "Tor zu", description: "" }, stored, 3)).toEqual({ expectedVersion: 3, name: "Tor zu", description: null });
  });

  it("reads the storylines naming a flag from the API's refusal", () => {
    const usages = [{ id: "s1", name: "Der Nebelpakt", assetId: "a1" }];
    expect(flagUsagesOf({ details: { reason: "flagInUse", usages } })).toEqual(usages);
    expect(flagUsagesOf({ details: { reason: "other" } })).toBeNull();
  });
});
