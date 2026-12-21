import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCatalogItem, getItem, type ItemCatalogFilter, listCampaignItems, listItemCatalog } from "./api";

const PAGE_SIZE = 50;

/** Pages of the catalog, ordered by code (the name as typed); the archived ones come from the campaign list. */
export function itemsQuery(campaignId: string, filter: ItemCatalogFilter & { archived?: boolean }) {
  const { archived, ...query } = filter;
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "items", "list", filter),
    queryFn: ({ pageParam }) => {
      const paging = { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) };
      if (!archived) return listItemCatalog(campaignId, { ...query, ...paging });
      return listCampaignItems(campaignId, { ...query, status: "ARCHIVED", ...paging });
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}

/** The catalog's entry of an item asset (a chosen reference names the asset); null when the viewer can't use it. */
export function itemByAssetQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "items", "asset", assetId),
    queryFn: async () => (await listItemCatalog(campaignId, { assetId, limit: 1 })).data[0] ?? null,
    ...cachePolicy("list"),
  });
}

/** Items an instance of the magic item `baseFor` (its asset) can be made of, by name or code. */
export function baseItemsQuery(campaignId: string, baseFor: string, search: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "items", "bases", baseFor, search),
    queryFn: async () => (await listItemCatalog(campaignId, { baseFor, limit: PAGE_SIZE, ...(search ? { search } : {}) })).data,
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

