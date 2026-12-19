import { and, eq, inArray, isNull } from "drizzle-orm";

import { normalizeFilename } from "#core/storage/filename";
import {
  campaignRows,
  type ExportContext,
  type ExportRecord,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";
import { assetMedia, mediaFiles } from "#src/modules/media/domain/entities/MediaTable";
import type { MediaFileRow } from "#src/modules/media/domain/repository/MediaRepository";

/** Where a file lies in the ZIP file. */
function pathOf(row: ExportRecord): string {
  return `media/${row.id as string}/${normalizeFilename(row.originalName as string)}`;
}

/** A file as `media-files` names it; `file` is its place in the ZIP file, null when the bytes stay out. */
function fileRecord(row: ExportRecord, file: string | null): ExportRecord {
  return {
    id: row.id,
    scope: row.scope,
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    durationSeconds: row.durationSeconds,
    title: row.title,
    altText: row.altText,
    createdAt: row.createdAt,
    file,
  };
}

/**
 * A shared (global) file as an official version names it: without its bytes, since an import in
 * this app refers to the shared file itself.
 */
export function sharedFileRecord(row: MediaFileRow): ExportRecord {
  return fileRecord(row, null);
}

/**
 * The campaign's delivered files, and the shared (official) files its content refers to (their
 * bytes go along too, so another app can import the export). A file attached only to content
 * that stays out (another player's private note) stays out with it.
 */
async function exportedFiles(context: ExportContext): Promise<ExportRecord[]> {
  const delivered = and(eq(mediaFiles.status, "READY"), isNull(mediaFiles.objectDeletedAt));
  const own = await campaignRows(context.db, mediaFiles, context.campaignId, delivered);
  const assignments = await campaignRows(context.db, assetMedia, context.campaignId);
  const ownIds = new Set(own.map((row) => row.id as string));
  const sharedIds = [...new Set(assignments.map((row) => row.mediaId as string))].filter((id) => !ownIds.has(id));
  const shared =
    context.campaignId && sharedIds.length > 0
      ? await context.db
          .select()
          .from(mediaFiles)
          .where(and(delivered, eq(mediaFiles.scope, "SYSTEM"), isNull(mediaFiles.deletedAt), inArray(mediaFiles.id, sharedIds)))
      : [];
  const files: ExportRecord[] = [...own, ...shared];

  if (context.hiddenAssetIds.size === 0) return files;

  const shown = new Set<string>();
  const hidden = new Set<string>();

  for (const row of assignments) {
    (context.hiddenAssetIds.has(row.assetId as string) ? hidden : shown).add(row.mediaId as string);
  }
  return files.filter((row) => shown.has(row.id as string) || !hidden.has(row.id as string));
}

/**
 * Files of the campaign (`media-files`, with their place in the ZIP when files go along), each
 * content record's pictures and music (`media`), and the files themselves.
 */
export function registerMediaExports(importExport: ImportExportModuleDependencies): void {
  importExport.exports.registerFile({
    module: "media",
    name: "media-files",
    tables: ["media_files"],
    async rows(context) {
      return (await exportedFiles(context)).map((row) => fileRecord(row, context.includeMedia ? pathOf(row) : null));
    },
  });
  importExport.exports.registerAssetPart({
    module: "media",
    key: "media",
    tables: ["asset_media"],
    async of(context, assetIds) {
      const wanted = new Set(assetIds);
      const byAsset = new Map<string, ExportRecord[]>();
      const rows = await campaignRows(context.db, assetMedia, context.campaignId);

      for (const row of rows.sort((a, b) => (a.displayOrder as number) - (b.displayOrder as number))) {
        const assetId = row.assetId as string;

        if (!wanted.has(assetId)) continue;
        byAsset.set(assetId, [
          ...(byAsset.get(assetId) ?? []),
          {
            mediaId: row.mediaId,
            role: row.role,
            title: row.title,
            caption: row.caption,
            altText: row.altText,
            language: row.language,
            translations: row.translations,
            crop: row.crop,
            visibility: row.visibility,
            isPrimary: row.isPrimary,
            displayOrder: row.displayOrder,
          },
        ]);
      }
      return byAsset;
    },
  });
  importExport.exports.registerAttachments({
    module: "media",
    async list(context) {
      return (await exportedFiles(context)).map((row) => ({
        path: pathOf(row),
        storageKey: row.storageKey as string,
        sizeBytes: Number(row.sizeBytes),
      }));
    },
  });
  importExport.exports.exclude({
    module: "media",
    tables: ["media_uploads"],
    reason: "Uploads under way; only finished files go along",
  });
  importExport.exports.exclude({
    module: "media",
    tables: ["campaign_pictures"],
    reason: "The campaign's picture is chosen by its game master; a campaign built from an export chooses its own",
  });
}
