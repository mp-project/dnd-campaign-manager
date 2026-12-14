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
