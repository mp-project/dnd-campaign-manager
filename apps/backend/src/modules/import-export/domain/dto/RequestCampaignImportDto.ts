import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ImportOptionsSchema } from "#src/modules/import-export/domain/CampaignImport";
import { CampaignImportBaseSchema } from "#src/modules/import-export/domain/dto/BaseCampaignImportDto";

export const RequestCampaignImportsParamsSchema = z.strictObject({ campaignId: uuidDto });

export const RequestCampaignImportParamsSchema = RequestCampaignImportsParamsSchema.extend({ importId: uuidDto });

export const RequestCampaignImportPartParamsSchema = RequestCampaignImportParamsSchema.extend({
  partNumber: z.coerce.number().int().positive().max(10_000),
});

export const RequestCampaignImportTemplateParamsSchema = RequestCampaignImportsParamsSchema.extend({
  contentType: CampaignImportBaseSchema.shape.contentType,
});

/** Announces the file: which kind of content it brings, its name, type and size. */
export const CreateCampaignImportSchema = CampaignImportBaseSchema.pick({
  contentType: true,
  fileName: true,
  mimeType: true,
  sizeBytes: true,
});

/** The decision after the check: a strategy for duplicates and choices per entry. */
export const ConfirmCampaignImportSchema = ImportOptionsSchema;

export const RequestOwnCampaignImportParamsSchema = z.strictObject({ importId: uuidDto });

export const RequestOwnCampaignImportPartParamsSchema = RequestOwnCampaignImportParamsSchema.extend({
  partNumber: RequestCampaignImportPartParamsSchema.shape.partNumber,
});

/** Announces the ZIP of an export to build a new campaign from. */
export const CreateOwnCampaignImportSchema = CampaignImportBaseSchema.pick({ fileName: true, mimeType: true, sizeBytes: true });

/** The new campaign's name and ruleset (the export's preselected in the client). */
export const ConfirmOwnCampaignImportSchema = z.strictObject({ name: z.string().trim().min(1).max(160), rulesetId: uuidDto });

export type CreateOwnCampaignImportDto = z.infer<typeof CreateOwnCampaignImportSchema>;
export type ConfirmOwnCampaignImportDto = z.infer<typeof ConfirmOwnCampaignImportSchema>;
export type CreateCampaignImportDto = z.infer<typeof CreateCampaignImportSchema>;
export type ConfirmCampaignImportDto = z.infer<typeof ConfirmCampaignImportSchema>;
