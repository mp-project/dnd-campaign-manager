import { z } from "zod";

import { CampaignExportBaseSchema } from "#src/modules/import-export/domain/dto/BaseCampaignExportDto";
import type { CampaignExportRow } from "#src/modules/import-export/domain/entities/CampaignExportsTable";

export const ResponseCampaignExportSchema = CampaignExportBaseSchema;

/** The campaign's exports still downloadable or under way, newest first. */
export const ResponseCampaignExportListSchema = z.strictObject({ data: z.array(ResponseCampaignExportSchema) });

/**
 * Where the file can be fetched: a signed storage link valid for `expiresInSeconds`, or null where
 * storage can't hand out links (local development), then the file comes through `…/file`.
 */
export const ResponseCampaignExportLinkSchema = z.strictObject({
  url: z.string().nullable(),
  expiresInSeconds: z.number().int().positive().nullable(),
});

/** What an export would hold now: records per data file, media files and their size in bytes. */
export const ResponseCampaignExportPreviewSchema = z.strictObject({
  counts: z.record(z.string(), z.number().int().min(0)),
  mediaFiles: z.number().int().min(0),
  mediaBytes: z.number().int().min(0),
});

export type ResponseCampaignExportPreviewDto = z.infer<typeof ResponseCampaignExportPreviewSchema>;
export type ResponseCampaignExportDto = z.infer<typeof ResponseCampaignExportSchema>;
export type ResponseCampaignExportListDto = z.infer<typeof ResponseCampaignExportListSchema>;
export type ResponseCampaignExportLinkDto = z.infer<typeof ResponseCampaignExportLinkSchema>;

export function toCampaignExportResponse(row: CampaignExportRow): ResponseCampaignExportDto {
  return {
    id: row.id,
    includeMedia: row.includeMedia,
    status: row.status,
    progress: { done: row.progressDone, total: row.progressTotal },
    counts: row.counts,
    fileName: row.fileName,
    sizeBytes: row.sizeBytes,
    failure: row.failure,
    requestedBy: row.requestedBy,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
  };
}
