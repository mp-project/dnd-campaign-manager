import type { SearchAssetType } from "@/core/search/useSearch";

import type { ChronicleEntry, ChronicleKind, ChronicleVisibility, CreateChronicleEntryBody, UpdateChronicleEntryBody } from "./api";
import { CHRONICLE_TEXT_MAX } from "./model";

/** Who reads an entry, as the form offers it: the game master's, all players, or those chosen. */
export type ReadersMode = "GM_ONLY" | "PLAYERS" | "CHOSEN";

/** `""`: by time (new entries only); `"none"`: between sessions; else the session's id. */
type SessionChoice = string;

export type EntryForm = {
  text: string;
  kind: ChronicleKind;
  session: SessionChoice;
  subjectAssetId: string | null;
  readers: ReadersMode;
  visibleTo: string[];
  openThread: boolean;
  resolved: boolean;
};

export type EntryErrors = Partial<Record<"text" | "visibleTo", "required" | "tooLong">>;

/** Content an entry may be about. */
export const SUBJECT_TYPES: readonly SearchAssetType[] = [
  "NPC",
  "LOCATION",
  "FACTION",
  "QUEST",
  "ENCOUNTER",
  "MONSTER",
  "ITEM",
  "PLAYER_CHARACTER",
  "NOTE",
];

export function blankEntryForm(sessionId: string | null = null): EntryForm {
  return {
    text: "",
    kind: "NOTE",
    session: sessionId ?? "",
    subjectAssetId: null,
    readers: "GM_ONLY",
    visibleTo: [],
    openThread: false,
    resolved: false,
  };
}

export function entryFormOf(entry: ChronicleEntry): EntryForm {
  return {
    text: entry.text ?? "",
    kind: entry.kind,
    session: entry.sessionId ?? "none",
    subjectAssetId: entry.subjectAssetId,
    readers: entry.visibility === "GM_ONLY" ? "GM_ONLY" : entry.visibleTo?.length ? "CHOSEN" : "PLAYERS",
    visibleTo: [...(entry.visibleTo ?? [])],
    openThread: entry.openThread,
    resolved: !!entry.resolvedAt,
  };
}

/** The checks of the API at the field; recorded entries have no text of their own. */
export function checkEntry(form: EntryForm, recorded: boolean): EntryErrors {
  const errors: EntryErrors = {};
  if (!recorded) {
    if (!form.text.trim()) errors.text = "required";
    else if (form.text.length > CHRONICLE_TEXT_MAX) errors.text = "tooLong";
  }
  if (form.readers === "CHOSEN" && form.visibleTo.length === 0) errors.visibleTo = "required";
  return errors;
}

const visibilityOf = (form: EntryForm): ChronicleVisibility => (form.readers === "GM_ONLY" ? "GM_ONLY" : "PLAYERS");
const visibleToOf = (form: EntryForm) => (form.readers === "CHOSEN" ? [...form.visibleTo] : null);
const sessionIdOf = (choice: SessionChoice) => (choice === "none" ? null : choice);

export function createEntryBodyOf(form: EntryForm): CreateChronicleEntryBody {
  return {
    text: form.text.trim(),
    kind: form.kind,
    ...(form.session === "" ? {} : { sessionId: sessionIdOf(form.session) }),
    subjectAssetId: form.subjectAssetId,
    visibility: visibilityOf(form),
    visibleTo: visibleToOf(form),
    openThread: form.openThread,
  };
}

const sameList = (left: readonly string[] | null, right: readonly string[] | null) =>
  JSON.stringify([...(left ?? [])].sort()) === JSON.stringify([...(right ?? [])].sort());

/** Only what changed, at the entry's version; null when nothing did. A recorded entry sends no text, kind or subject. */
export function entryChangesOf(form: EntryForm, entry: ChronicleEntry): UpdateChronicleEntryBody | null {
  const before = entryFormOf(entry);
  const recorded = entry.code !== null;
  const body: UpdateChronicleEntryBody = { expectedVersion: entry.version };

  if (!recorded) {
    if (form.text.trim() !== before.text) body.text = form.text.trim();
    if (form.kind !== before.kind) body.kind = form.kind;
    if (form.subjectAssetId !== before.subjectAssetId) body.subjectAssetId = form.subjectAssetId;
  }
  if (form.session !== before.session && form.session !== "") body.sessionId = sessionIdOf(form.session);
  if (visibilityOf(form) !== entry.visibility || !sameList(visibleToOf(form), entry.visibleTo)) {
    body.visibility = visibilityOf(form);
    body.visibleTo = visibleToOf(form);
  }
  if (form.openThread !== before.openThread) body.openThread = form.openThread;
  if (form.openThread && form.resolved !== before.resolved) body.resolved = form.resolved;

  return Object.keys(body).length > 1 ? body : null;
}
