import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import {
  ASSET_TYPES,
  assetScopeEnum,
  assetStatusEnum,
} from "#src/modules/assets/domain/entities/AssetsTable";

/** Where the search term was found, best first. */
export const SEARCH_MATCHES = ["name", "tag", "summary"] as const;

/**
 * One hit: enough to show it in a list and open it (`assetType` + `id`); the page loads the rest
 * through its own route, where the rights are decided again.
 */
export const SearchResultSchema = z.strictObject({
  id: uuidDto,
  assetType: z.enum(ASSET_TYPES),
  name: z.string(),
  summary: z.string().nullable(),
  status: z.enum(assetStatusEnum.enumValues),
  scope: z.enum(assetScopeEnum.enumValues),
  /** `none` when the search listed a kind without a term. */
  matched: z.enum([...SEARCH_MATCHES, "none"]),
  /** The group of the hit within its type (notes: the category); null for types without groups. */
  facet: z.string().nullable(),
});

export const ResponseSearchSchema = z.strictObject({
  items: z.array(SearchResultSchema),
});

export type SearchResultDto = z.infer<typeof SearchResultSchema>;
export type ResponseSearchDto = z.infer<typeof ResponseSearchSchema>;
