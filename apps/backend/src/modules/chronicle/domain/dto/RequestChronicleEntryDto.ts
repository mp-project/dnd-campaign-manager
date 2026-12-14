import { z } from "zod";

import { booleanQueryDto, enumListQueryDto, paginationDto, uuidDto } from "#core/http/dto";
import { ChronicleEntryKindSchema } from "#src/modules/chronicle/domain/dto/BaseChronicleEntryDto";

export const RequestChronicleParamsSchema = z.strictObject({ campaignId: uuidDto });

export const RequestChronicleEntryParamsSchema = RequestChronicleParamsSchema.extend({ entryId: uuidDto });

/**
 * Newest first, a page at a time. `sessionId` narrows to one session (`none`: between the sessions),
 * `kind` to some kinds, `openThreads` to threads still open, `q` to entries whose text contains it.
 */
export const RequestChronicleQuerySchema = paginationDto.extend({
  sessionId: z.union([uuidDto, z.literal("none")]).optional(),
  kind: enumListQueryDto(ChronicleEntryKindSchema).optional(),
  openThreads: booleanQueryDto.optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

export type RequestChronicleQueryDto = z.infer<typeof RequestChronicleQuerySchema>;
