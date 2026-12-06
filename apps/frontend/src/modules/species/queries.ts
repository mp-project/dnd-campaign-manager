import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCatalogSpecies, listCampaignSpecies, listCatalogSpeciesVariants, listSpeciesCatalog, type SpeciesCatalogFilter } from "./api";

const PAGE_SIZE = 50;

/** Pages of the catalog by code; the archived ones come from the campaign list. */
export function speciesListQuery(campaignId: string, filter: SpeciesCatalogFilter & { archived?: boolean }) {
  // The archived ones are all the campaign's own; `scope` only applies to the catalog.
  const { archived, scope, ...query } = filter;
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "species", "list", filter),
    queryFn: ({ pageParam }) => {
      const paging = { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) };
      if (!archived) return listSpeciesCatalog(campaignId, { ...query, ...(scope ? { scope } : {}), ...paging });
      return listCampaignSpecies(campaignId, { ...query, status: "ARCHIVED", ...paging });
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}

/** One species with its definition, in the view the viewer gets. */
export function speciesQuery(campaignId: string, speciesId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "species", "detail", speciesId),
    queryFn: () => getCatalogSpecies(campaignId, speciesId),
    ...cachePolicy("content"),
  });
}

/** The variants of a species the viewer may read. */
export function speciesVariantsQuery(campaignId: string, speciesId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "species", "variants", speciesId),
    queryFn: async () => (await listCatalogSpeciesVariants(campaignId, speciesId)).data,
    ...cachePolicy("content"),
  });
}
