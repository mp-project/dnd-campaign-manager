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
 * One search: `q` from two characters; with `types` from one, or empty to list that kind by name
 * (a picker that opens before anything is typed). `facet` narrows one type to a group of it
 * (`searchFacets` of the content type, e.g. the notes' category `LORE`). `limit` hits at most.
 */
export const RequestSearchQuerySchema = z
  .strictObject({
    q: z.string().trim().max(200).default(""),
    types: typesDto.optional(),
    facet: z.string().regex(/^[A-Z][A-Z0-9_]{0,39}$/).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine((value) => value.q.length >= 2 || value.types !== undefined, {
    message: "Search for at least two characters, or narrow it to types",
    path: ["q"],
  })
  .refine((value) => value.facet === undefined || value.types?.length === 1, {
    message: "A group narrows exactly one type",
    path: ["facet"],
  });

export const RequestSearchParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export type RequestSearchQueryDto = z.infer<typeof RequestSearchQuerySchema>;
