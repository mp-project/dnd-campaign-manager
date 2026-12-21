import type { FieldChange } from "./api";

/**
 * The history as people read it: one entry per action (a save, an archive, an undo …) with who and
 * when, and per row it touched the fields with their value before and after. The API answers
 * field changes, newest first; the value before is the next older change of the same field, known
 * only when it is loaded (else just the new value shows).
 */

type ValueState = { known: true; value: unknown } | { known: false };

export type ChangedField = {
  field: string;
  kind: string;
  value: unknown;
  previous: ValueState;
  delta: number | null;
  redacted: boolean;
};

export type ChangedRow = { entityType: string; entityId: string; version: number; eventId: string; created: boolean; fields: ChangedField[] };

export type HistoryEntry = {
  actionId: string;
  action: string;
  actorId: string | null;
  createdAt: string;
  reason: string | null;
  /** Undoes an earlier change (`history.revert`) or restores a version (`history.restore`). */
  revertsEventId: string | null;
  restoredFromVersion: number | null;
  rows: ChangedRow[];
  /** Undone later by another entry. */
  undone: boolean;
  /** Every row was created by it: nothing to undo. */
  creation: boolean;
  /**
   * The API would undo the whole action as far as its changes go (`actionRevertible`): no row of
   * it only created, no field kept from undoing; also rows outside this history count.
   */
  revertible: boolean;
};

const rowKey = (change: Pick<FieldChange, "entityType" | "entityId">) => `${change.entityType}:${change.entityId}`;

export function entriesOf(changes: readonly FieldChange[]): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  const byAction = new Map<string, HistoryEntry>();
  const reverted = new Set(changes.flatMap((change) => (change.revertsEventId ? [change.revertsEventId] : [])));

  changes.forEach((change, index) => {
    let entry = byAction.get(change.actionId);
    if (!entry) {
      entry = {
        actionId: change.actionId,
        action: change.action,
        actorId: change.actorId,
        createdAt: change.createdAt,
        reason: change.reason,
        revertsEventId: change.revertsEventId,
        restoredFromVersion: change.restoredFromVersion,
        rows: [],
        undone: false,
        creation: true,
        revertible: change.actionRevertible,
      };
      byAction.set(change.actionId, entry);
      entries.push(entry);
    }
    let row = entry.rows.find((candidate) => candidate.eventId === change.eventId);
    if (!row) {
      row = { entityType: change.entityType, entityId: change.entityId, version: change.version, eventId: change.eventId, created: true, fields: [] };
      entry.rows.push(row);
    }
    if (reverted.has(change.eventId)) entry.undone = true;
    // Baseline values are the stored state when the row was created (or its history began): they
    // serve as the value before a later change, but aren't changes themselves.
    if (change.isBaseline) return;
    row.created = false;
    entry.creation = false;
    const older = changes.slice(index + 1).find((candidate) => rowKey(candidate) === rowKey(change) && candidate.field === change.field);
    row.fields.push({
      field: change.field,
      kind: change.kind,
      value: change.value,
      previous: older ? { known: true, value: older.value } : { known: false },
      delta: change.delta,
      redacted: change.redacted,
    });
  });
  return entries;
}

/** How a value shows in a change: as text, or only named (long texts, lists, rule parts). */
export type ShownValue = { kind: "empty" } | { kind: "text"; text: string } | { kind: "flag"; on: boolean } | { kind: "status"; status: string } | { kind: "complex" };

const SHORT_TEXT = 80;
const STATUS_FIELDS = new Set(["status"]);
// Stored codes (`EVOCATION`, `GENERAL`) and ids name nothing a person reads; they show as "changed".
const CODE = /^[A-Z][A-Z0-9_]*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function shownValue(field: string, value: unknown): ShownValue {
  if (value === null || value === undefined || value === "") return { kind: "empty" };
  if (typeof value === "boolean") return { kind: "flag", on: value };
  if (typeof value === "number") return { kind: "text", text: String(value) };
  if (typeof value === "string") {
    if (STATUS_FIELDS.has(field)) return { kind: "status", status: value };
    if (CODE.test(value) || UUID.test(value)) return { kind: "complex" };
    return value.length > SHORT_TEXT || value.includes("\n") ? { kind: "complex" } : { kind: "text", text: value };
  }
  return { kind: "complex" };
}

const ACTION_KEYS = [
  "create", "update", "delete", "archive", "restore", "fork", "updateTags", "updateLicense", "updateLanguage", "updateTranslation", "purge",
  "history_revert", "history_restore", "link_create", "link_update", "link_delete",
  "media_attach", "media_update", "media_detach",
  "reputation_createAccount", "reputation_adjust", "reputation_reverse", "other",
] as const;
export type ActionKey = (typeof ACTION_KEYS)[number];

/** The text of an action (`class.update` → `update`), with the parts that read differently. */
export function actionKey(action: string): ActionKey {
  const [subject = "", ...rest] = action.split(".");
  const verb = rest[rest.length - 1] ?? action;
  const prefix: Record<string, string> = { history: "history_", assetLink: "link_", assetMedia: "media_", reputation: "reputation_" };
  const key = `${prefix[subject] ?? ""}${verb}`;
  return (ACTION_KEYS as readonly string[]).includes(key) ? (key as ActionKey) : "other";
}

/** Rows that hang off the content (links, pictures, the group's reputation with it) or are its asset; the rest is its own row. */
const ATTACHED_ROWS = new Set(["asset", "assetLink", "assetMedia", "assetTranslation", "reputationAccount", "reputationEntry"]);

/** The content's own row an entry changed (a class row of a class), with its version. */
export function contentRowOf(entry: HistoryEntry): ChangedRow | null {
  return entry.rows.find((row) => !ATTACHED_ROWS.has(row.entityType)) ?? null;
}

/** The newest version of every row seen in the loaded entries, newest first. */
export function latestVersions(entries: readonly HistoryEntry[]): Map<string, number> {
  const latest = new Map<string, number>();
  for (const entry of entries) {
    for (const row of entry.rows) {
      const key = `${row.entityType}:${row.entityId}`;
      if (!latest.has(key)) latest.set(key, row.version);
    }
  }
  return latest;
}

/** The part of the content a row is: the content itself, a link, a picture or a translation. */
export function rowPart(entityType: string): "asset" | "assetLink" | "assetMedia" | "assetTranslation" | "reputation" | "other" {
  if (entityType === "reputationAccount" || entityType === "reputationEntry") return "reputation";
  return entityType === "asset" || entityType === "assetLink" || entityType === "assetMedia" || entityType === "assetTranslation" ? entityType : "other";
}

/**
 * Whether an entry may be undone: the API can undo its action at all (`revertible`: nothing only
 * created, nothing kept from undoing), it isn't undone yet and it is no undo itself (an undo is
 * final, for everybody). On the content's asset row the campaign
 * undoes only the content's own actions, archiving and restoring; a restore or `asset.update` there
 * is the administrators'.
 */
export function undoable(entry: HistoryEntry, administrator: boolean): boolean {
  if (!entry.revertible || entry.creation || entry.undone || entry.action === "history.revert") return false;
  if (administrator) return true;
  const touchesAsset = entry.rows.some((row) => row.entityType === "asset" && !row.created && row.fields.length > 0);
  return !touchesAsset || !(entry.action.startsWith("history.") || entry.action === "asset.update");
}
