import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import {
  ImportOptionsSchema,
  ImportPreviewSchema,
  ImportResultSchema,
} from "#src/modules/import-export/domain/CampaignImport";
import { CAMPAIGN_IMPORT_STATUSES } from "#src/modules/import-export/domain/entities/CampaignImportsTable";

/**
 * An import of one kind of content: the file, how far the worker got, what the check found
 * (`preview`), what was chosen (`options`) and how it went (`result`).
 */
export const CampaignImportBaseSchema = z.strictObject({
  id: uuidDto,
  /** The campaign it brings content into; for a whole campaign the one it built, null before. */
  campaignId: uuidDto.nullable(),
  /** The kind of content, named like the export's data file (`locations`, `npcs` …), or `campaign`. */
  contentType: z.string().min(1).max(60),
  fileName: z.string().min(1).max(255),
  /** `application/zip` (an export) or `application/json` (a template filled in). */
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
  /** Parts are sent in this size, the last one with the rest. */
  partSizeBytes: z.number().int().positive(),
  status: z.enum(CAMPAIGN_IMPORT_STATUSES),
  progress: z.strictObject({ done: z.number().int().min(0), total: z.number().int().min(0) }),
  /** Parts that arrived, while the file is still uploading. */
  uploadedParts: z.array(z.number().int().positive()).nullable(),
  preview: ImportPreviewSchema.nullable(),
  options: ImportOptionsSchema.nullable(),
  result: ImportResultSchema.nullable(),
  /** Why it failed: `format`, `version`, `empty`, `storage`, `unexpected`, `stale`. */
  failure: z.string().nullable(),
  requestedBy: uuidDto.nullable(),
  /** The marketplace package version it adopts; null for imports of a file. */
  packageVersionId: uuidDto.nullable(),
  createdAt: isoDateTimeDto,
  checkedAt: isoDateTimeDto.nullable(),
  finishedAt: isoDateTimeDto.nullable(),
  /** When it is dropped: a day after the last step while open, a week once done. */
  expiresAt: isoDateTimeDto,
});
