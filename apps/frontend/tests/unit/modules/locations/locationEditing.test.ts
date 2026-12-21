import { describe, expect, it } from "vitest";

import type { FullLocation } from "@/modules/locations/api";
import type { ContentShare } from "@/modules/content-shares/api";
import {
  audienceOf,
  blankLocationForm,
  changesOf,
  checkLocation,
  createBodyOf,
  locationFormOf,
  travelMinutesOf,
} from "@/modules/locations/locationEditing";

const CITY = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const TOWER = "4f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const fits = () => true;

const stored = {
  view: "FULL",
  id: "5f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  assetId: "6f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  version: 3,
  assetVersion: 2,
  name: "Grauhafen",
  summary: null,
  status: "ACTIVE",
  parentId: null,
  type: "CITY",
  accessibility: "RESTRICTED",
  accessCondition: "Passierschein",
  epithet: null,
  condition: "INTACT",
  description: "",
  secret: "Schmuggel",
  secretRevealedAt: "2026-12-01T10:00:00.000Z",
  gmNotes: null,
  ambienceAssetIds: [],
  connections: [
    { key: "way-1", targetId: TOWER, kind: "TRADE_ROAD", travelMinutes: 270, travelMode: "MOUNT", danger: null, bidirectional: true, note: null },
  ],
} as unknown as FullLocation;

describe("location editing", () => {
  it("fills the form from the place and its share, travel times as hours and minutes", () => {
    const share = { audience: "SELECTED_PLAYERS", recipientMemberIds: ["m1"] } as ContentShare;
    const form = locationFormOf(stored, share);
    expect(form).toMatchObject({ audience: "SELECTED_PLAYERS", recipientMemberIds: ["m1"], secretRevealed: true, parentId: "" });
    expect(form.ways[0]).toMatchObject({ hours: "4", minutes: "30", danger: "" });
    expect(locationFormOf(stored, null).audience).toBe("GM");
  });

  it("sends only what changed, and an open place without its condition", () => {
    const base = locationFormOf(stored, null);
    const form = { ...base, accessibility: "OPEN" as const, ways: base.ways.map((row) => ({ ...row, minutes: "45" })) };
    expect(changesOf(form, base)).toEqual({
      accessibility: "OPEN",
      accessCondition: null,
      connections: [{ ...stored.connections[0], travelMinutes: 285 }],
    });
  });

  it("ends the reveal with the secret", () => {
    const base = locationFormOf(stored, null);
    expect(changesOf({ ...base, secret: "  " }, base)).toEqual({ secret: null, secretRevealed: false });
  });

  it("creates without empty values and without a reveal", () => {
    const body = createBodyOf({ ...blankLocationForm({ parentId: CITY, type: "BUILDING" }), name: " Kupferkrug ", secret: "x", secretRevealed: true });
    expect(body).toEqual({
      name: "Kupferkrug",
      type: "BUILDING",
      parentId: CITY,
      status: "ACTIVE",
      accessibility: "OPEN",
      condition: "INTACT",
      description: "",
      secret: "x",
      connections: [],
      ambienceAssetIds: [],
    });
  });

  it("asks for a share only when players see it", () => {
    expect(audienceOf(blankLocationForm())).toBeNull();
    expect(audienceOf({ ...blankLocationForm(), audience: "ALL_PLAYERS", recipientMemberIds: ["m1"] })).toEqual({ audience: "ALL_PLAYERS", recipientMemberIds: [] });
  });

  it("reads travel times; nothing typed is none", () => {
    expect(travelMinutesOf({ hours: "", minutes: "" })).toBeNull();
    expect(travelMinutesOf({ hours: "2", minutes: "" })).toBe(120);
  });

  it("checks name, parent, recipients and ways like the API", () => {
    const form = {
      ...blankLocationForm(),
      parentId: CITY,
      audience: "SELECTED_PLAYERS" as const,
      ways: [
        { key: "way-1", targetId: "", kind: "PATH" as const, hours: "1", minutes: "75", travelMode: "" as const, danger: "" as const, bidirectional: true, note: "" },
      ],
    };
    const issues = checkLocation(form, () => false);
    expect(Object.fromEntries([...issues].map(([field, issue]) => [field, issue.key]))).toEqual({
      name: "nameRequired",
      parentId: "parentLevel",
      recipientMemberIds: "recipientsRequired",
      ways: "wayTarget",
    });
    expect(checkLocation({ ...blankLocationForm(), name: "Elaria" }, fits).size).toBe(0);
  });
});
