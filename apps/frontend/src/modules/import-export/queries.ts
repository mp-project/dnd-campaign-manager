import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey, meKey } from "@/core/api/queryClient";

import { getCampaignImport, getOwnCampaignImport, listCampaignExports, listCampaignImports, listOwnCampaignImports, previewCampaignExport } from "./api";

/** The campaign's exports, newest first; realtime `exports` reloads them while the worker builds. */
export function campaignExportsQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "exports", "list"),
    queryFn: () => listCampaignExports(campaignId),
    ...cachePolicy("live"),
  });
}

/** What an export would hold now (counted on the server, nothing built). */
export function campaignExportPreviewQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "exports", "preview"),
    queryFn: () => previewCampaignExport(campaignId),
    ...cachePolicy("live"),
  });
}

/** The campaign's imports of the last week; realtime `imports` reloads them. */
export function campaignImportsQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "imports", "list"),
    queryFn: () => listCampaignImports(campaignId),
    ...cachePolicy("live"),
  });
}

/** One import with its preview or result; realtime `imports` reloads it while the worker is at it. */
export function campaignImportQuery(campaignId: string, importId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "imports", importId),
    queryFn: () => getCampaignImport(campaignId, importId),
    ...cachePolicy("live"),
  });
}

/** The account's imports of whole campaigns; realtime `imports` to the account reloads them. */
export const ownCampaignImportsQuery = queryOptions({
  queryKey: meKey("campaign-imports", "list"),
  queryFn: listOwnCampaignImports,
  ...cachePolicy("live"),
});

/** One import of a whole campaign with what it holds or how far it got. */
export function ownCampaignImportQuery(importId: string) {
  return queryOptions({
    queryKey: meKey("campaign-imports", importId),
    queryFn: () => getOwnCampaignImport(importId),
    ...cachePolicy("live"),
  });
}
