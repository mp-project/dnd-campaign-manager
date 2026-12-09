import { describe, expect, it } from "vitest";

import type { FieldChange } from "@/modules/history/api";
import { actionKey, contentRowOf, entriesOf, latestVersions, shownValue, undoable } from "@/modules/history/model";

const ASSET = "00000000-0000-4000-8000-000000000001";
const CLASS_ROW = "00000000-0000-4000-8000-000000000002";
const LINK = "00000000-0000-4000-8000-000000000003";
let seq = 100;

function change(over: Partial<FieldChange> & Pick<FieldChange, "actionId" | "eventId" | "field">): FieldChange {
  return {
    seq: seq--,
    action: "class.update",
    entityType: "asset",
    entityId: ASSET,
    version: 1,
    kind: "value",
    value: null,
    delta: null,
    redacted: false,
    isBaseline: false,
    actionRevertible: true,
    actorId: "00000000-0000-4000-8000-0000000000aa",
    reason: null,
    revertsEventId: null,
    restoredFromVersion: null,
    createdAt: "2026-12-06T10:00:00.000Z",
    lastChangedAt: "2026-12-06T10:00:00.000Z",
    ...over,
  };
}

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("history entries", () => {
  // Newest first, as the API answers.
  const changes: FieldChange[] = [
    // 3: undoes the rename
    change({ actionId: uuid(30), eventId: uuid(31), action: "history.revert", field: "title", value: "Mönch", version: 3, revertsEventId: uuid(21) }),
    // 2: rename plus a new hit die and a link
    change({ actionId: uuid(20), eventId: uuid(21), field: "title", value: "Schattenmönch", version: 2 }),
    change({ actionId: uuid(20), eventId: uuid(22), entityType: "class", entityId: CLASS_ROW, field: "hitDie", value: 10, version: 2 }),
    change({ actionId: uuid(20), eventId: uuid(23), action: "assetLink.create", entityType: "assetLink", entityId: LINK, field: "label", value: "Quelle", isBaseline: true }),
    // 1: created (baseline values only)
    change({ actionId: uuid(10), eventId: uuid(11), action: "class.create", field: "title", value: "Mönch", isBaseline: true }),
    change({ actionId: uuid(10), eventId: uuid(12), action: "class.create", entityType: "class", entityId: CLASS_ROW, field: "hitDie", value: 8, isBaseline: true }),
  ];
  const entries = entriesOf(changes);

  it("groups changes by action, newest first", () => {
    expect(entries.map((entry) => entry.actionId)).toEqual([uuid(30), uuid(20), uuid(10)]);
    expect(entries[1]!.rows.map((row) => row.entityType)).toEqual(["asset", "class", "assetLink"]);
  });

  it("takes the value before from the next older change, baseline included", () => {
    const hitDie = entries[1]!.rows[1]!.fields[0]!;
    expect(hitDie.value).toBe(10);
    expect(hitDie.previous).toEqual({ known: true, value: 8 });
    expect(entries[1]!.rows[0]!.fields[0]!.previous).toEqual({ known: true, value: "Mönch" });
  });

  it("shows baseline values only as created rows, not as changes", () => {
    expect(entries[2]!.creation).toBe(true);
    expect(entries[2]!.rows.every((row) => row.created && row.fields.length === 0)).toBe(true);
    const link = entries[1]!.rows[2]!;
    expect(link.created).toBe(true);
    expect(entries[1]!.creation).toBe(false);
  });

  it("marks an action undone when a later entry reverts one of its rows", () => {
    expect(entries[1]!.undone).toBe(true);
    expect(entries[0]!.undone).toBe(false);
  });

  it("finds the content's own row and the newest version of each row", () => {
    expect(contentRowOf(entries[1]!)?.entityType).toBe("class");
    expect(contentRowOf(entries[0]!)).toBeNull();
    expect(latestVersions(entries).get(`class:${CLASS_ROW}`)).toBe(2);
    expect(latestVersions(entries).get(`asset:${ASSET}`)).toBe(3);
  });

  it("leaves the value before unknown when it isn't loaded", () => {
    const [only] = entriesOf([change({ actionId: uuid(40), eventId: uuid(41), field: "title", value: "Neu" })]);
    expect(only!.rows[0]!.fields[0]!.previous).toEqual({ known: false });
  });
});

describe("shown values", () => {
  it("prints simple values and names the rest", () => {
    expect(shownValue("title", "Mönch")).toEqual({ kind: "text", text: "Mönch" });
    expect(shownValue("hitDie", 8)).toEqual({ kind: "text", text: "8" });
    expect(shownValue("isRitual", false)).toEqual({ kind: "flag", on: false });
    expect(shownValue("status", "ACTIVE")).toEqual({ kind: "status", status: "ACTIVE" });
    expect(shownValue("summary", "")).toEqual({ kind: "empty" });
    expect(shownValue("summary", null)).toEqual({ kind: "empty" });
    expect(shownValue("school", "EVOCATION")).toEqual({ kind: "complex" });
    expect(shownValue("assetFamilyId", ASSET)).toEqual({ kind: "complex" });
    expect(shownValue("description", "a".repeat(81))).toEqual({ kind: "complex" });
    expect(shownValue("description", "eins\nzwei")).toEqual({ kind: "complex" });
    expect(shownValue("levels", [{ level: 1 }])).toEqual({ kind: "complex" });
  });
});

describe("action keys", () => {
  it("names actions by their verb and the parts that read differently", () => {
    expect(actionKey("class.update")).toBe("update");
    expect(actionKey("species.variant.create")).toBe("create");
    expect(actionKey("history.revert")).toBe("history_revert");
    expect(actionKey("history.restore")).toBe("history_restore");
    expect(actionKey("reputation.adjust")).toBe("reputation_adjust");
    expect(actionKey("reputation.unknown")).toBe("other");
    expect(actionKey("assetLink.delete")).toBe("link_delete");
    expect(actionKey("assetMedia.attach")).toBe("media_attach");
    expect(actionKey("item.somethingNew")).toBe("other");
  });
});

describe("undoable", () => {
  const entry = (action: string, rows: Array<{ entityType: string; fields: number }>) =>
    entriesOf(
      rows.flatMap((row, index) =>
        Array.from({ length: row.fields }, (_, field) =>
          change({ actionId: uuid(90), eventId: uuid(91 + index), action, entityType: row.entityType, entityId: row.entityType === "asset" ? ASSET : CLASS_ROW, field: `f${field}` }),
        ),
      ),
    )[0]!;

  it("offers the content's own actions and undoing on its own row", () => {
    expect(undoable(entry("class.update", [{ entityType: "asset", fields: 1 }, { entityType: "class", fields: 1 }]), false)).toBe(true);
    expect(undoable(entry("history.restore", [{ entityType: "class", fields: 1 }]), false)).toBe(true);
  });

  it("never offers an action the API can't undo as a whole, e.g. one that also put a place on a map", () => {
    const mixed = entriesOf([
      change({ actionId: uuid(80), eventId: uuid(81), action: "location.positions", entityType: "locationPosition", field: "x", actionRevertible: false }),
    ])[0]!;
    expect(undoable(mixed, true)).toBe(false);
    expect(undoable(mixed, false)).toBe(false);
  });

  it("never offers undoing an undo", () => {
    expect(undoable(entry("history.revert", [{ entityType: "class", fields: 1 }]), false)).toBe(false);
    expect(undoable(entry("history.revert", [{ entityType: "asset", fields: 1 }]), true)).toBe(false);
  });

  it("leaves a restore or a metadata change of the asset row to administrators", () => {
    const restore = entry("history.restore", [{ entityType: "asset", fields: 1 }]);
    expect(undoable(restore, false)).toBe(false);
    expect(undoable(restore, true)).toBe(true);
    expect(undoable(entry("asset.update", [{ entityType: "asset", fields: 1 }]), false)).toBe(false);
  });
});
