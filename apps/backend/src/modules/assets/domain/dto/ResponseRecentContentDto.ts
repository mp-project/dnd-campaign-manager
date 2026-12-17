import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";

const RecentContentItemSchema = z.strictObject({
  assetId: uuidDto,
  assetType: z.string(),
  name: z.string(),
  campaign: z.strictObject({ id: uuidDto, slug: z.string(), name: z.string() }),
  /** When the viewer changed it last. */
  changedAt: isoDateTimeDto,
});

/** Content the viewer changed lately in their campaigns and still reads, most recent first. */
export const ResponseRecentContentSchema = z.strictObject({ data: z.array(RecentContentItemSchema) });

export type ResponseRecentContentDto = z.infer<typeof ResponseRecentContentSchema>;
