import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey, meKey } from "@/core/api/queryClient";

import type { ContentLanguage } from "@/core/content/language";

import {
  getCampaignImport,
  getOwnCampaignImport,
  listCampaignExports,
  listCampaignImports,
  listContentOrigins,
  listContentUpdates,
  listOwnCampaignImports,
  getContentTranslation,
  previewCampaignExport,
  readContentLicense,
} from "./api";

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

/** The packages the campaign took over with their newest version; below `imports`, so a finished update reloads it. */
export function contentUpdatesQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "imports", "updates"),
    queryFn: () => listContentUpdates(campaignId),
    ...cachePolicy("list"),
  });
}

/**
 * Where content came from, asked anew whenever it is shown (`changed` follows every edit of the
 * content, which no realtime message names here); below `imports`, so an import reloads it too.
 */
export function contentOriginsQuery(campaignId: string, assetIds: readonly string[]) {
  const ids = [...new Set(assetIds)].sort();

  return queryOptions({
    queryKey: campaignKey(campaignId, "imports", "origins", ids),
    queryFn: async () => {
      const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, index) => ids.slice(index * 100, index * 100 + 100));

      return (await Promise.all(chunks.map((chunk) => listContentOrigins(campaignId, chunk)))).flat();
    },
    enabled: ids.length > 0,
    ...cachePolicy("live"),
  });
}

/** The licence of one piece of content; always reloaded, as no realtime message names it here. */
export function contentLicenseQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "imports", "license", assetId),
    queryFn: () => readContentLicense(campaignId, assetId),
    ...cachePolicy("live"),
  });
}

/** The texts of a piece of content in one language, original beside translation (`ContentTranslationDialog`). */
export function contentTranslationQuery(campaignId: string, assetId: string, language: ContentLanguage) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "imports", "translation", assetId, language),
    queryFn: () => getContentTranslation(campaignId, assetId, language),
    ...cachePolicy("private"),
  });
}
