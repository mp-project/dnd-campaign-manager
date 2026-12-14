import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { CAMPAIGN_EXPORT_STATUSES } from "#src/modules/import-export/domain/entities/CampaignExportsTable";

const CampaignExportStatusSchema = z.enum(CAMPAIGN_EXPORT_STATUSES);

/** An export of a campaign: what it contains, how far the worker got, where its file is. */
export const CampaignExportBaseSchema = z.strictObject({
  id: uuidDto,
  /** Pictures, maps and music go along as files of their own. */
  includeMedia: z.boolean(),
  status: CampaignExportStatusSchema,
  progress: z.strictObject({ done: z.number().int().min(0), total: z.number().int().min(0) }),
  /** Records per data file and the number of media files (`media`), once built. */
  counts: z.record(z.string(), z.number().int().min(0)),
  fileName: z.string(),
  sizeBytes: z.number().int().min(0).nullable(),
  /** Why it failed: `stale` (the worker never finished it), `storage`, `unexpected`. */
  failure: z.string().nullable(),
  requestedBy: uuidDto.nullable(),
  createdAt: isoDateTimeDto,
  finishedAt: isoDateTimeDto.nullable(),
  /** Until when the file can be downloaded; it is deleted afterwards. */
  expiresAt: isoDateTimeDto.nullable(),
});
