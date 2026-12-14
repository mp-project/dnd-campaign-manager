import { and, eq, isNull } from "drizzle-orm";

import { normalizeFilename } from "#core/storage/filename";
import {
  campaignRows,
  type ExportContext,
  type ExportRecord,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";
import { assetMedia, mediaFiles } from "#src/modules/media/domain/entities/MediaTable";

/** Where a file lies in the ZIP file. */
function pathOf(row: ExportRecord): string {
  return `media/${row.id as string}/${normalizeFilename(row.originalName as string)}`;
}

/**
 * The campaign's delivered files. A file attached only to content that stays out (another
 * player's private note) stays out with it.
 */
async function exportedFiles(context: ExportContext): Promise<ExportRecord[]> {
  const files = await campaignRows(
    context.db,
    mediaFiles,
    context.campaignId,
    and(eq(mediaFiles.status, "READY"), isNull(mediaFiles.objectDeletedAt)),
  );

  if (context.hiddenAssetIds.size === 0) return files;

  const shown = new Set<string>();
  const hidden = new Set<string>();

  for (const row of await campaignRows(context.db, assetMedia, context.campaignId)) {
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
      return (await exportedFiles(context)).map((row) => ({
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
        file: context.includeMedia ? pathOf(row) : null,
      }));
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
}
