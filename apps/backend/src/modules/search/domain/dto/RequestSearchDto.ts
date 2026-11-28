import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ASSET_TYPES } from "#src/modules/assets/domain/entities/AssetsTable";

/**
 * Content types to search, repeated (`types=NOTE&types=SPELL`) or as a comma list. Parsing twice (route, then
 * controller) gives the same list, so an already split list is taken as it is.
 */
const typesDto = z.preprocess(
  (value) =>
    typeof value === "string"
      ? [...new Set(value.split(",").map((type) => type.trim()).filter(Boolean))]
      : value,
  z.array(z.enum(ASSET_TYPES)).min(1).max(ASSET_TYPES.length),
);

/**
 * One search: `q` from two characters, from one when `types` narrows it (a picker for one kind of
 * content); `limit` hits at most.
 */
export const RequestSearchQuerySchema = z
  .strictObject({
    q: z.string().trim().min(1).max(200),
    types: typesDto.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine((value) => value.q.length >= 2 || value.types !== undefined, {
    message: "Search for at least two characters, or narrow it to types",
    path: ["q"],
  });

export const RequestSearchParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export type RequestSearchQueryDto = z.infer<typeof RequestSearchQuerySchema>;
