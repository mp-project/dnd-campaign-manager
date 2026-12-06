import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import {
  type ClassCatalogFilter,
  getCampaignClass,
  getCampaignSubclass,
  getCatalogClass,
  getCatalogSubclass,
  listCampaignClasses,
  listCampaignSubclasses,
  listClassCatalog,
  listClassSubclasses,
} from "./api";

const PAGE_SIZE = 50;

/** Pages of the catalog by code; the archived ones come from the campaign list. */
export function classesQuery(campaignId: string, filter: ClassCatalogFilter & { archived?: boolean }) {
  // The archived ones are all the campaign's own; `scope` only applies to the catalog.
  const { archived, scope, ...query } = filter;
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "classes", "list", filter),
    queryFn: ({ pageParam }) => {
      const paging = { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) };
      if (!archived) return listClassCatalog(campaignId, { ...query, ...(scope ? { scope } : {}), ...paging });
      return listCampaignClasses(campaignId, { ...query, status: "ARCHIVED", ...paging });
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}

/** One class with its definition, in the view the viewer gets. */
export function classQuery(campaignId: string, classId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "classes", "detail", classId),
    queryFn: () => getCatalogClass(campaignId, classId),
    ...cachePolicy("content"),
  });
}

/** The subclasses of a class the viewer may read (subclass changes send `classes` too). */
export function classSubclassesQuery(campaignId: string, classId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "classes", "subclasses", classId),
    queryFn: () => listClassSubclasses(campaignId, classId),
    ...cachePolicy("content"),
  });
}

/** One of the campaign's own classes in the full view, as the editor starts from it. */
export function editableClassQuery(campaignId: string, classId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "classes", "editable", classId),
    queryFn: () => getCampaignClass(campaignId, classId),
    ...cachePolicy("private"),
  });
}

/** One subclass in the view the viewer gets (its short overview). */
export function subclassQuery(campaignId: string, subclassId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "classes", "subclass", subclassId),
    queryFn: () => getCatalogSubclass(campaignId, subclassId),
    ...cachePolicy("content"),
  });
}

/** The campaign's own deactivated (archived) subclasses of a class, for those who manage them. */
export function archivedSubclassesQuery(campaignId: string, classId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "classes", "subclasses", classId, "archived"),
    queryFn: async () => (await listCampaignSubclasses(campaignId, { classId, status: "ARCHIVED", limit: 100 })).data,
    ...cachePolicy("list"),
  });
}

/** One of the campaign's own subclasses in the full view, as the editor starts from it. */
export function editableSubclassQuery(campaignId: string, subclassId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "classes", "editable-subclass", subclassId),
    queryFn: () => getCampaignSubclass(campaignId, subclassId),
    ...cachePolicy("private"),
  });
}
