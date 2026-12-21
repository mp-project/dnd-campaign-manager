import { z } from "zod";

import { jsonValueDto } from "#core/http/dto";
import { CampaignImportBaseSchema } from "#src/modules/import-export/domain/dto/BaseCampaignImportDto";
import type { CampaignImportRow } from "#src/modules/import-export/domain/entities/CampaignImportsTable";

export const ResponseCampaignImportSchema = CampaignImportBaseSchema;

/** The campaign's imports of the last week, newest first. */
export const ResponseCampaignImportListSchema = z.strictObject({ data: z.array(ResponseCampaignImportSchema) });

export const ResponseCampaignImportPartSchema = z.strictObject({
  partNumber: z.number().int().positive(),
  sizeBytes: z.number().int().positive(),
});

/** The kinds of content an import can bring, named like the export's data files. */
export const ResponseCampaignImportTypesSchema = z.strictObject({
  data: z.array(z.strictObject({ contentType: z.string(), assetType: z.string() })),
});

/** A file of the import format with one example entry, to fill in by hand. */
export const ResponseCampaignImportTemplateSchema = z.strictObject({
  format: z.string(),
  formatVersion: z.number().int(),
  files: z.record(z.string(), z.array(z.record(z.string(), jsonValueDto))),
});

export type ResponseCampaignImportDto = z.infer<typeof ResponseCampaignImportSchema>;
export type ResponseCampaignImportListDto = z.infer<typeof ResponseCampaignImportListSchema>;
export type ResponseCampaignImportPartDto = z.infer<typeof ResponseCampaignImportPartSchema>;
export type ResponseCampaignImportTypesDto = z.infer<typeof ResponseCampaignImportTypesSchema>;
export type ResponseCampaignImportTemplateDto = z.infer<typeof ResponseCampaignImportTemplateSchema>;

export function toCampaignImportResponse(row: CampaignImportRow, uploadedParts: number[] | null = null): ResponseCampaignImportDto {
  return {
    id: row.id,
    campaignId: row.campaignId,
    contentType: row.contentType,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    partSizeBytes: row.partSizeBytes,
    status: row.status,
    progress: { done: row.progressDone, total: row.progressTotal },
    uploadedParts,
    preview: row.preview,
    options: row.options,
    result: row.result,
    failure: row.failure,
    requestedBy: row.requestedBy,
    packageVersionId: row.packageVersionId,
    createdAt: row.createdAt.toISOString(),
    checkedAt: row.checkedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt.toISOString(),
  };
}
