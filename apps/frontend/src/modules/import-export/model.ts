import { ref } from "vue";

import type { IconName } from "@/components/base/iconNames";

import type { CampaignExport, CampaignImport, ImportResultEntry, OwnCampaignImport } from "./api";

/**
 * The areas the overview groups an export's data files into, each with the files it counts (rows
 * hanging below others, like positions and markers, go along without a number of their own).
 */
export const EXPORT_AREAS = [
  { id: "world", icon: "nav-welt", files: ["locations", "npcs", "factions", "monsters", "reputation-accounts"] },
  { id: "adventure", icon: "nav-abenteuer", files: ["storylines", "storyline-sections", "quests", "encounters", "flags", "playlists", "sounds"] },
  {
    id: "compendium",
    icon: "nav-kompendium",
    files: ["classes", "subclasses", "species", "species-variants", "backgrounds", "feats", "features", "spells", "spell-lists", "items"],
  },
  { id: "play", icon: "nav-sessions", files: ["characters", "sessions", "chronicle-entries"] },
  { id: "notes", icon: "nav-notizen", files: ["notes"] },
] as const satisfies readonly { id: string; icon: IconName; files: readonly string[] }[];

export type ExportArea = (typeof EXPORT_AREAS)[number];

/** Records of an area's files. */
export function areaCount(area: ExportArea, counts: Record<string, number>): number {
  return area.files.reduce((sum, file) => sum + (counts[file] ?? 0), 0);
}

/** Whether the worker is still at it. */
export function isUnderWay(row: Pick<CampaignExport, "status">): boolean {
  return row.status === "PENDING" || row.status === "RUNNING";
}

/** Share of the work done, 0..1. */
export function progressShare(row: Pick<CampaignExport, "progress">): number {
  return row.progress.total > 0 ? Math.min(1, row.progress.done / row.progress.total) : 0;
}

const PENDING_KEY = "questaria.exports.pending";

type PendingExport = { campaignId: string; exportId: string };

/**
 * Exports this browser tab asked for and hasn't heard the end of, so the app can tell once one is
 * ready wherever it is (`ReadyWatcher`). Kept for the tab's session only.
 */
export function pendingExports(): PendingExport[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "[]");

    return Array.isArray(value) ? (value as PendingExport[]) : [];
  } catch {
    // A damaged entry is forgotten; at worst no toast comes, the tab still shows the export.
    return [];
  }
}

/** Remembers an export this tab asked for; `ReadyWatcher` shows its toast at once. */
export function rememberPendingExport(entry: PendingExport): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify([...pendingExports(), entry]));
  exportsChanged.value += 1;
}

export function forgetPendingExport(exportId: string): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pendingExports().filter((entry) => entry.exportId !== exportId)));
}

/** Bumped by realtime `exports` of any campaign, so `ReadyWatcher` looks again. */
export const exportsChanged = ref(0);

/**
 * The kinds of content an import brings (the export's data file names), each with the list it
 * starts from (its route `<list>-import` opens the drawer) and the list's icon; `content` brings
 * every kind of a file together.
 */
const IMPORT_KINDS = [
  { contentType: "locations", list: "campaign-locations", icon: "nav-orte" },
  { contentType: "npcs", list: "campaign-npcs", icon: "nav-personen" },
  { contentType: "factions", list: "campaign-factions", icon: "nav-fraktionen" },
  { contentType: "monsters", list: "campaign-monsters", icon: "nav-monster" },
  { contentType: "quests", list: "campaign-quests", icon: "nav-quests" },
  { contentType: "encounters", list: "campaign-encounters", icon: "nav-encounter" },
  { contentType: "items", list: "campaign-items", icon: "nav-gegenstaende" },
  { contentType: "spells", list: "campaign-spells", icon: "nav-zauber" },
  { contentType: "spell-lists", list: "campaign-spell-lists", icon: "nav-zauber" },
  { contentType: "feats", list: "campaign-feats", icon: "nav-talente" },
  { contentType: "backgrounds", list: "campaign-backgrounds", icon: "nav-hintergruende" },
  // Every kind a file holds at once, started from the settings tab „Daten“.
  { contentType: "content", list: "campaign-settings-data", icon: "aktion-import" },
  // A marketplace package adopted into the campaign: started in the marketplace, shown in the same drawer.
  { contentType: "package", list: "campaign-settings-data", icon: "nav-marketplace" },
  // A newer version of a package the campaign holds: started from the list of updates, shown in the same drawer.
  { contentType: "update", list: "campaign-settings-data", icon: "ui-refresh" },
  // A dataset into official content (workbench, official library), administrators only: a drawer of its own beside `content`.
  { contentType: "dataset", list: "campaign-settings-data", route: "campaign-settings-data-dataset", path: "datensatz", icon: "nav-regelwerk" },
] as const satisfies readonly { contentType: string; list: string; route?: string; path?: string; icon: IconName }[];

export type ImportKind = (typeof IMPORT_KINDS)[number];
export type ImportContentType = ImportKind["contentType"];

/** Imports of several kinds at once, shown in the drawer of `content` (the settings tab „Daten“). */
const MIXED_IMPORTS: ReadonlySet<string> = new Set(["content", "package", "update"]);

/** Whether the drawer of `contentType` shows an import of `rowContentType`. */
export function drawerShows(contentType: string, rowContentType: string): boolean {
  return contentType === rowContentType || (MIXED_IMPORTS.has(contentType) && MIXED_IMPORTS.has(rowContentType));
}

export function importKindOf(contentType: string): ImportKind | undefined {
  return IMPORT_KINDS.find((kind) => kind.contentType === contentType);
}

/** The route of a kind's drawer: `<list>-import`, unless the kind names its own (a second drawer below the same list). */
export function importRouteName(kind: ImportKind): string {
  return "route" in kind ? kind.route : `${kind.list}-import`;
}

/**
 * The import the server starts itself when a campaign is created with official content: the
 * ruleset's official rule content copied in. It has no file, no list to open it from and no checks.
 */
export const OFFICIAL_IMPORT = "official";

/** Kinds only packages and official content bring, so no list imports them from a file. */
const PACKAGE_KINDS = ["classes", "subclasses", "species", "species-variants", "features"] as const;

/** The name of a kind for sentences; a kind this app doesn't know (newer server) reads as content. */
export function importKindKey(contentType: string) {
  if (contentType === OFFICIAL_IMPORT) return "import-export.kinds.official" as const;
  const packageKind = PACKAGE_KINDS.find((known) => known === contentType);
  // i18n-dynamic: import-export.kinds.*
  if (packageKind) return `import-export.kinds.${packageKind}` as const;
  const kind = importKindOf(contentType);

  return kind ? (`import-export.kinds.${kind.contentType}` as const) : ("import-export.kinds.other" as const);
}

/** Where an import stands for the drawer: its step and whether the worker is at it. */
export function importStepOf(row: Pick<CampaignImport, "status"> | null): "file" | "check" | "write" {
  if (!row || row.status === "UPLOADING") return "file";
  if (row.status === "CHECKING" || row.status === "CHECKED") return "check";
  return "write";
}

export function importUnderWay(row: Pick<CampaignImport, "status">): boolean {
  return row.status === "CHECKING" || row.status === "APPLYING";
}

/**
 * Entries of a finished import per outcome. Imports built like a whole campaign (the official package)
 * name no entries, only counts per file: their written records count as created. A dataset counts
 * what it kept and what was as the file says already as skipped.
 */
export function outcomeCounts(row: Pick<CampaignImport, "result">): Record<string, number> {
  const counts: Record<string, number> = {};
  const add = (outcome: string, amount: number) => {
    if (amount > 0) counts[outcome] = (counts[outcome] ?? 0) + amount;
  };

  const dataset = row.result?.dataset;

  if (dataset) {
    add("CREATED", dataset.created);
    add("UPDATED", dataset.updated);
    add("SKIPPED", dataset.kept.total + dataset.unchanged);
    add("FAILED", dataset.failed.total);
    return counts;
  }
  for (const entry of row.result?.entries ?? []) add(entry.outcome, 1);
  if (!row.result?.entries.length) {
    for (const file of row.result?.files ?? []) {
      add("CREATED", file.written);
      add("SKIPPED", file.skipped);
      add("FAILED", file.failed);
    }
  }
  return counts;
}

const WRITTEN_OUTCOMES: ReadonlySet<string> = new Set(["CREATED", "UPDATED", "COPIED"]);

/**
 * What of a finished import didn't work: entries that didn't come (refused by the content, or left
 * out because the file's values don't fit) and those that came with a field emptied or a picture missing.
 */
export function importProblems(row: Pick<CampaignImport, "result">): { failed: ImportResultEntry[]; noted: ImportResultEntry[] } {
  const entries = row.result?.entries ?? [];

  return {
    failed: entries.filter(
      (entry) => entry.outcome === "FAILED" || (entry.outcome === "SKIPPED" && entry.issues.some((issue) => issue.code === "INVALID")),
    ),
    noted: entries.filter((entry) => WRITTEN_OUTCOMES.has(entry.outcome) && entry.issues.length > 0),
  };
}

const FAILURES = ["format", "version", "empty", "ids", "tooLarge", "storage", "unexpected", "stale", "interrupted", "storageFull"] as const;

/** Why a whole import failed; a reason this app doesn't know (newer server) reads as unexpected. */
export function importFailureKey(failure: string | null) {
  const known = FAILURES.find((reason) => reason === failure) ?? "unexpected";

  // i18n-dynamic: import-export.import.failure.*
  return `import-export.import.failure.${known}` as const;
}

const PENDING_IMPORTS_KEY = "questaria.imports.pending";

type PendingImport = { campaignId: string; importId: string; contentType: string };

/** Imports this tab confirmed and hasn't seen the end of (a toast tells once they are written). */
export function pendingImports(): PendingImport[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(PENDING_IMPORTS_KEY) ?? "[]");

    return Array.isArray(value) ? (value as PendingImport[]) : [];
  } catch {
    // A damaged entry is forgotten; at worst no toast comes, the list still shows the import.
    return [];
  }
}

export function rememberPendingImport(entry: PendingImport): void {
  sessionStorage.setItem(PENDING_IMPORTS_KEY, JSON.stringify([...pendingImports().filter((item) => item.importId !== entry.importId), entry]));
}

export function forgetPendingImport(importId: string): void {
  sessionStorage.setItem(PENDING_IMPORTS_KEY, JSON.stringify(pendingImports().filter((entry) => entry.importId !== importId)));
}

/** Bumped by realtime `imports` of any campaign, so the watcher looks again. */
export const importsChanged = ref(0);

/** What an import of a whole campaign is about: building the campaign, waiting for a decision … */
export function campaignImportStage(row: Pick<OwnCampaignImport, "status">): "upload" | "check" | "decide" | "build" | "paused" | "done" | "failed" {
  switch (row.status) {
    case "UPLOADING":
      return "upload";
    case "CHECKING":
      return "check";
    case "CHECKED":
      return "decide";
    case "APPLYING":
      return "build";
    case "PAUSED":
      return "paused";
    case "DONE":
      return "done";
    default:
      return "failed";
  }
}

/** Share of a running import's work done, 0..1. */
export function importProgressShare(row: Pick<OwnCampaignImport, "progress">): number {
  return row.progress.total > 0 ? Math.min(1, row.progress.done / row.progress.total) : 0;
}

/**
 * The ruleset a campaign from this export starts with: the export's (by code and edition), else
 * one of the same edition, else none (the person chooses).
 */
export function rulesetFor<R extends { id: string; code: string; editionYear: number }>(
  holds: { ruleset: { code: string; editionYear: number } | null } | undefined,
  rulesets: readonly R[],
): string {
  const wanted = holds?.ruleset;

  if (!wanted) return rulesets.length === 1 ? rulesets[0]!.id : "";
  return (
    rulesets.find((ruleset) => ruleset.code === wanted.code && ruleset.editionYear === wanted.editionYear)?.id ??
    rulesets.find((ruleset) => ruleset.editionYear === wanted.editionYear)?.id ??
    ""
  );
}
