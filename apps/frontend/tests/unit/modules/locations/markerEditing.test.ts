import { describe, expect, it } from "vitest";

import type { FullLocationMarker } from "@/modules/locations/api";
import { blankMarkerForm, checkMarker, createMarkerBodyOf, markerChangesOf, markerFormOf } from "@/modules/locations/markerEditing";

const stored = {
  view: "FULL",
  id: "m1",
  locationId: "l1",
  number: 3,
  label: "Vorräte",
  targetAssetId: null,
  gmNote: "Vergiftet",
  x: 0.4,
  y: 0.6,
  showLabel: true,
  visibility: "GM_ONLY",
  version: 5,
} as FullLocationMarker;

describe("marker editing", () => {
  it("needs a label and keeps the limits", () => {
    expect(checkMarker(blankMarkerForm())).toEqual({ label: "required" });
    expect(checkMarker({ ...blankMarkerForm(), label: "x".repeat(121), gmNote: "y".repeat(2001) })).toEqual({ label: "tooLong", gmNote: "tooLong" });
  });

  it("creates with the point and leaves empty optional fields out", () => {
    expect(createMarkerBodyOf({ ...blankMarkerForm(), label: " Tür " }, { x: 0.1, y: 0.2 })).toEqual({
      label: "Tür",
      x: 0.1,
      y: 0.2,
      showLabel: true,
      visibility: "GM_ONLY",
    });
  });

  it("sends only changed fields with the version, nothing when nothing changed", () => {
    const form = markerFormOf(stored);

    expect(markerChangesOf(form, markerFormOf(stored), 5)).toBeNull();
    expect(markerChangesOf({ ...form, gmNote: "  ", visibility: "WITH_LOCATION" }, markerFormOf(stored), 5)).toEqual({
      gmNote: null,
      visibility: "WITH_LOCATION",
      expectedVersion: 5,
    });
  });
});
