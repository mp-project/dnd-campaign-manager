import type { AppDatabase } from "#core/db/pool";
import type { ImportResultEntry } from "#src/modules/import-export/domain/CampaignImport";
import type { CampaignImportsRepository } from "#src/modules/import-export/domain/repository/CampaignImportsRepository";
import type { ImportJournal, NotedEntry, NotedPart } from "#src/modules/import-export/imports/CampaignImportRunner";

/** The key under which a part's own outcome is noted, apart from its records' row ids. */
const PART_KEY = "";

/**
 * The journal of an import's write: read once when the run begins (what earlier runs did), then
 * kept in step with every note, which is written to the database before the write goes on.
 */
export async function loadImportJournal(db: AppDatabase, repository: CampaignImportsRepository, importId: string): Promise<ImportJournal> {
  const entries = new Map<string, NotedEntry>();
  const rows = new Map<string, string | null>();
  const parts = new Map<string, NotedPart>();
  const media = new Map<string, string>();

  for (const row of await repository.listJournal(db, importId)) {
    if (row.kind === "ENTRY" && row.result) {
      entries.set(`${row.file}:${row.key}`, {
        assetId: row.assetId,
        rowId: row.targetId,
        result: row.result as ImportResultEntry,
        complete: row.complete,
        later: row.later,
      });
    } else if (row.kind === "ROW" && row.key === PART_KEY && row.result) {
      parts.set(row.file, row.result as NotedPart);
    } else if (row.kind === "ROW") {
      rows.set(`${row.file}:${row.key}`, row.targetId);
    } else if (row.kind === "MEDIA" && row.targetId) {
      media.set(row.key, row.targetId);
    }
  }

  return {
    entry: (file, key) => entries.get(`${file}:${key}`),
    rows: () => rows,
    part: (file) => parts.get(file),
    media: () => media,
    noteEntry: async (file, key, entry) => {
      await repository.noteJournal(db, {
        importId,
        kind: "ENTRY",
        file,
        key,
        assetId: entry.assetId,
        targetId: entry.rowId,
        result: entry.result,
        complete: entry.complete,
        later: entry.later,
      });
      entries.set(`${file}:${key}`, entry);
    },
    noteRewritten: async (file, key) => {
      const entry = entries.get(`${file}:${key}`);

      if (!entry?.later) return;
      await repository.noteJournal(db, { importId, kind: "ENTRY", file, key, later: false });
      entries.set(`${file}:${key}`, { ...entry, later: false });
    },
    noteRow: async (file, rowId, targetId) => {
      await repository.noteJournal(db, { importId, kind: "ROW", file, key: rowId, targetId });
      rows.set(`${file}:${rowId}`, targetId);
    },
    notePart: async (file, outcome) => {
      await repository.noteJournal(db, { importId, kind: "ROW", file, key: PART_KEY, result: outcome });
      parts.set(file, outcome);
    },
    noteMedia: async (exportId, storedId) => {
      await repository.noteJournal(db, { importId, kind: "MEDIA", file: "media-files", key: exportId, targetId: storedId });
      media.set(exportId, storedId);
    },
  };
}
