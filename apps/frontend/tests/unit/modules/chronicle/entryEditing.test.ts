import { describe, expect, it } from "vitest";

import type { ChronicleEntry } from "@/modules/chronicle/api";
import { blankEntryForm, checkEntry, createEntryBodyOf, entryChangesOf, entryFormOf } from "@/modules/chronicle/entryEditing";
import { groupBySession } from "@/modules/chronicle/model";

const entry = (overrides: Partial<ChronicleEntry> = {}): ChronicleEntry => ({
  id: "e1",
  version: 3,
  campaignId: "c1",
  sessionId: "s1",
  kind: "NOTE",
  occurredAt: "2026-12-14T19:00:00.000Z",
  text: "Die Gruppe erreicht das Nordtor.",
  textHtml: "<p>Die Gruppe erreicht das Nordtor.</p>",
  code: null,
  params: {},
  subjectAssetId: null,
  visibility: "GM_ONLY",
  visibleTo: null,
  openThread: false,
  resolvedAt: null,
  createdAt: "2026-12-14T19:00:00.000Z",
  updatedAt: "2026-12-14T19:00:00.000Z",
  createdBy: "u1",
  updatedBy: null,
  ...overrides,
} as ChronicleEntry);

describe("chronicle entries", () => {
  it("groups entries by session as they follow each other", () => {
    const groups = groupBySession([entry({ id: "a" }), entry({ id: "b" }), entry({ id: "c", sessionId: null }), entry({ id: "d" })]);
    expect(groups.map((group) => [group.sessionId, group.entries.map((item) => item.id)])).toEqual([
      ["s1", ["a", "b"]],
      [null, ["c"]],
      ["s1", ["d"]],
    ]);
  });

  it("writes a new entry by time unless a session is chosen, readers only when chosen", () => {
    const form = { ...blankEntryForm(), text: " Neu ", readers: "CHOSEN" as const, visibleTo: ["p1"] };
    expect(createEntryBodyOf(form)).toEqual({
      text: "Neu",
      kind: "NOTE",
      subjectAssetId: null,
      visibility: "PLAYERS",
      visibleTo: ["p1"],
      openThread: false,
    });
    expect(createEntryBodyOf({ ...blankEntryForm(), text: "X", session: "none" })).toMatchObject({ sessionId: null, visibleTo: null });
    expect(checkEntry({ ...blankEntryForm(), readers: "CHOSEN" }, false)).toEqual({ text: "required", visibleTo: "required" });
  });

  it("sends only what changed; a recorded entry never its text, kind or subject", () => {
    const written = entry();
    expect(entryChangesOf(entryFormOf(written), written)).toBeNull();
    expect(entryChangesOf({ ...entryFormOf(written), readers: "PLAYERS", session: "none" }, written)).toEqual({
      expectedVersion: 3,
      sessionId: null,
      visibility: "PLAYERS",
      visibleTo: null,
    });

    const recorded = entry({ text: null, textHtml: null, code: "quest.state", openThread: true });
    expect(entryChangesOf({ ...entryFormOf(recorded), kind: "STORY", text: "X", resolved: true }, recorded)).toEqual({
      expectedVersion: 3,
      resolved: true,
    });
    expect(checkEntry(entryFormOf(recorded), true)).toEqual({});
  });
});
