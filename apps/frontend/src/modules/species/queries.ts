import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import {
  getCatalogSpecies,
  getSpecies,
  getSpeciesVariant,
  listCampaignSpecies,
  listCatalogSpeciesVariants,
  listSpeciesCatalog,
  listSpeciesVariants,
  type SpeciesCatalogFilter,
} from "./api";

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

/** One of the campaign's own species in the full view, as the editor starts from it. */
export function editableSpeciesQuery(campaignId: string, speciesId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "species", "editable", speciesId),
    queryFn: () => getSpecies(campaignId, speciesId),
    ...cachePolicy("private"),
  });
}

/** Every variant of one of the campaign's own species (their groups and grant keys bind the editor). */
export function editableVariantsQuery(campaignId: string, speciesId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "species", "editable-variants", speciesId),
    queryFn: async () => (await listSpeciesVariants(campaignId, speciesId)).data,
    ...cachePolicy("private"),
  });
}

/** One variant of the campaign's own species in the full view, as the variant editor starts from it. */
export function editableVariantQuery(campaignId: string, speciesId: string, variantId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "species", "editable-variant", variantId),
    queryFn: () => getSpeciesVariant(campaignId, speciesId, variantId),
    ...cachePolicy("private"),
  });
}
