import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { type BackgroundCatalogFilter, getBackground, getCatalogBackground, listBackgroundCatalog, listCampaignBackgrounds } from "./api";

const PAGE_SIZE = 50;

/** Pages of the catalog by code; the archived ones come from the campaign list. */
export function backgroundsQuery(campaignId: string, filter: BackgroundCatalogFilter & { archived?: boolean }) {
  // The archived ones are all the campaign's own; `scope` only applies to the catalog.
  const { archived, scope, ...query } = filter;
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "backgrounds", "list", filter),
    queryFn: ({ pageParam }) => {
      const paging = { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) };
      if (!archived) return listBackgroundCatalog(campaignId, { ...query, ...(scope ? { scope } : {}), ...paging });
      return listCampaignBackgrounds(campaignId, { ...query, status: "ARCHIVED", ...paging });
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}

/** One background with its definition, in the view the viewer gets. */
export function backgroundQuery(campaignId: string, backgroundId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "backgrounds", "detail", backgroundId),
    queryFn: () => getCatalogBackground(campaignId, backgroundId),
    ...cachePolicy("content"),
  });
}

/** One of the campaign's own backgrounds in the full view, as the editor starts from it. */
export function editableBackgroundQuery(campaignId: string, backgroundId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "backgrounds", "editable", backgroundId),
    queryFn: () => getBackground(campaignId, backgroundId),
    ...cachePolicy("private"),
  });
}
