/** What a chronicle entry is about; the chronicle's filters and icons go by it. */
export const CHRONICLE_ENTRY_KINDS = [
  "STORY",
  "NPC",
  "LOCATION",
  "ITEM",
  "QUEST",
  "COMBAT",
  "REWARD",
  "REPUTATION",
  "NOTE",
  "CHARACTER",
  "OTHER",
] as const;

export type ChronicleEntryKind = (typeof CHRONICLE_ENTRY_KINDS)[number];

/** Who reads an entry: game master and editors only, or the players as well (all, or the ones named). */
export const CHRONICLE_ENTRY_VISIBILITIES = ["GM_ONLY", "PLAYERS"] as const;

export type ChronicleEntryVisibility = (typeof CHRONICLE_ENTRY_VISIBILITIES)[number];

/**
 * What a module reports for the chronicle: the `chronicle` part of a domain event's payload. The
 * chronicle's durable handler writes one entry per event from it, belonging to the session of the
 * event's time. Like every payload: codes, numbers and ids, never content text; the app writes the
 * sentence from `code` and `params` in the reader's language and names content by its current name.
 * Players read it only with `visibility: "PLAYERS"` (all, or `visibleTo`) and only while they read
 * `subjectAssetId`.
 */
export type ChronicleFact = {
  kind: ChronicleEntryKind;
  /** `<subject>.<what happened>`, e.g. `quest.state`. */
  code: string;
  params: Readonly<Record<string, string | number | boolean | null>>;
  subjectAssetId: string | null;
  visibility: ChronicleEntryVisibility;
  visibleTo?: readonly string[] | null;
};

/** A domain event's payload that carries a fact for the chronicle. */
export type ChroniclePayload = { chronicle: ChronicleFact };
