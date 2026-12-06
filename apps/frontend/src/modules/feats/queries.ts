import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { type FeatCatalogFilter, getCatalogFeat, getFeat, getFeatCategories, listCampaignFeats, listFeatCatalog } from "./api";

const PAGE_SIZE = 50;

/** Pages of the catalog by code; the archived ones come from the campaign list. */
export function featsQuery(campaignId: string, filter: FeatCatalogFilter & { archived?: boolean }) {
  // The archived ones are all the campaign's own; `scope` only applies to the catalog.
  const { archived, scope, ...query } = filter;
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "feats", "list", filter),
    queryFn: ({ pageParam }) => {
      const paging = { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) };
      if (!archived) return listFeatCatalog(campaignId, { ...query, ...(scope ? { scope } : {}), ...paging });
      return listCampaignFeats(campaignId, { ...query, status: "ARCHIVED", ...paging });
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}

/** One feat with its definition, in the view the viewer gets. */
export function featQuery(campaignId: string, featId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "feats", "detail", featId),
    queryFn: () => getCatalogFeat(campaignId, featId),
    ...cachePolicy("content"),
  });
}

/** The categories of the campaign's ruleset, for the filter (and later the editor). */
export function featCategoriesQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "feats", "categories"),
    queryFn: () => getFeatCategories(campaignId),
    ...cachePolicy("static"),
  });
}

/** One of the campaign's own feats in the full view, for the editor (fresh each time it opens). */
export function editableFeatQuery(campaignId: string, featId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "feats", "editable", featId),
    queryFn: () => getFeat(campaignId, featId),
    ...cachePolicy("private"),
  });
}
