import { z } from "zod";

import { contentLanguageQueryDto } from "#core/content/language";
import { enumListQueryDto, uuidDto } from "#core/http/dto";
import { ASSET_TYPES } from "#src/modules/assets/domain/entities/AssetsTable";

/** Content types to search, repeated (`types=NOTE&types=SPELL`) or as a comma list. */
const typesDto = enumListQueryDto(z.enum(ASSET_TYPES));

/**
 * One search: `q` from two characters; with `types` from one, or empty to list that kind by name
 * (a picker that opens before anything is typed). `facet` narrows one type to a group of it
 * (`searchFacets` of the content type, e.g. the notes' category `LORE`). `language` leaves out content stated to be in another one. `limit` hits at most.
 */
export const RequestSearchQuerySchema = z
  .strictObject({
    q: z.string().trim().max(200).default(""),
    types: typesDto.optional(),
    facet: z.string().regex(/^[A-Z][A-Z0-9_]{0,39}$/).optional(),
    language: contentLanguageQueryDto,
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
