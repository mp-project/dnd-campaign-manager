import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { listCampaignExports, previewCampaignExport } from "./api";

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
