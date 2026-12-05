import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCatalogFeature, getCatalogItem, getItem, type ItemCatalogFilter, listCampaignItems, listItemCatalog } from "./api";

const PAGE_SIZE = 50;

/** Pages of the catalog, ordered by code (the name as typed); the archived ones come from the campaign list. */
export function itemsQuery(campaignId: string, filter: ItemCatalogFilter & { archived?: boolean }) {
  // The archived ones are all the campaign's own; `scope` only applies to the catalog.
  const { archived, scope, ...query } = filter;
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "items", "list", filter),
    queryFn: ({ pageParam }) => {
      const paging = { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) };
      if (!archived) return listItemCatalog(campaignId, { ...query, ...(scope ? { scope } : {}), ...paging });
      return listCampaignItems(campaignId, { ...query, status: "ARCHIVED", ...paging });
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}

/** One item with its details, in the view the viewer gets. */
export function itemQuery(campaignId: string, itemId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "items", "detail", itemId),
    queryFn: () => getCatalogItem(campaignId, itemId),
    ...cachePolicy("content"),
  });
}

/** One of the campaign's own items for the editor (drafts and archived ones included). */
export function editableItemQuery(campaignId: string, itemId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "items", "editable", itemId),
    queryFn: () => getItem(campaignId, itemId),
    ...cachePolicy("private"),
  });
}

/** A feature of the catalog, for the parameters a granted feature asks to be bound. */
export function catalogFeatureQuery(campaignId: string, featureId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "features", "detail", featureId),
    queryFn: () => getCatalogFeature(campaignId, featureId),
    ...cachePolicy("content"),
  });
}
