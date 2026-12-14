import { ref } from "vue";

import type { IconName } from "@/components/base/iconNames";

import type { CampaignExport } from "./api";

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
 * ready wherever it is (`ExportReadyWatcher`). Kept for the tab's session only.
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

export function rememberPendingExport(entry: PendingExport): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify([...pendingExports(), entry]));
}

export function forgetPendingExport(exportId: string): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pendingExports().filter((entry) => entry.exportId !== exportId)));
}

/** Bumped by realtime `exports` of any campaign, so `ExportReadyWatcher` looks again. */
export const exportsChanged = ref(0);
