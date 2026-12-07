import { z } from "zod";

import { isoDateTimeDto, paginationDto, uuidDto } from "#core/http/dto";

export const RequestContentSharesParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestContentShareItemParamsSchema = RequestContentSharesParamsSchema.extend({
  shareId: uuidDto,
});

export const RequestContentSharesQuerySchema = paginationDto.extend({
  /** Only shares revealed to the viewer after this point, for the popup of new shares. */
  since: isoDateTimeDto.optional(),
  /** Only the share of this asset (there is at most one), for the content's own editor. */
  assetId: uuidDto.optional(),
});

export type RequestContentSharesQueryDto = z.infer<typeof RequestContentSharesQuerySchema>;
