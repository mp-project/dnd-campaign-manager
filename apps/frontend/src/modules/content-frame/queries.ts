import { type QueryClient, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";
import { keepMediaLinks } from "@/modules/media/queries";

import { type ContentFrame, getContentAppearances, getContentFrame } from "./api";

/**
 * Name, own id, licence, origin and cover of one piece of content, in one request for every part of
 * its window; the cover's links go into the cache its image reads from. Reloads with any other data
 * of the campaign (`FollowingQueryClient`), as no realtime message names it.
 */
export function contentFrameQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "frame", assetId, "window"),
    queryFn: async ({ client }) => {
      const frame = await getContentFrame(campaignId, assetId);
      if (frame.cover) keepMediaLinks(client, campaignId, [frame.cover]);
      return frame;
    },
    ...cachePolicy("private"),
  });
}

/** Where content appears (factions, quests, encounters, scenes); reloads like the frame. */
export function contentAppearancesQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "frame", assetId, "appearances"),
    queryFn: () => getContentAppearances(campaignId, assetId),
    ...cachePolicy("private"),
  });
}

/** Shows a saved licence or language statement at once. */
export function keepContentLicense(client: QueryClient, campaignId: string, license: ContentFrame["license"]): void {
  client.setQueryData(contentFrameQuery(campaignId, license.assetId).queryKey, (frame) => frame && { ...frame, license });
}
