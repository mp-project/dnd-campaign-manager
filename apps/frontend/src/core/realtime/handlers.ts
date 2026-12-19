import type { InvalidateMessage, RealtimeResource } from "@dnd/contracts";
import type { QueryClient } from "@tanstack/vue-query";

import { campaignKey, meKey } from "@/core/api/queryClient";

/**
 * What a module does when the server says one of its resources changed: usually invalidating its
 * queries, which loads them again through the API (where the rights are decided). Modules list
 * theirs as `realtime` in `defineFrontendModule`.
 */
export type RealtimeHandler = {
  resource: RealtimeResource;
  invalidate(message: InvalidateMessage, queryClient: QueryClient): Promise<void> | void;
};

/**
 * The app's own resources. A changed campaign (or the viewer's membership in it) loads the
 * campaign again: `watchCampaignAccess` then notices a changed role or a lost campaign and acts.
 */
export const CORE_REALTIME_HANDLERS: readonly RealtimeHandler[] = [
  {
    resource: "account",
    invalidate: (_message, queryClient) => queryClient.invalidateQueries({ queryKey: meKey() }),
  },
  {
    resource: "campaign",
    invalidate: async (message, queryClient) => {
      if (!message.campaignId) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "detail") }),
        queryClient.invalidateQueries({ queryKey: meKey("campaigns") }),
        // Archived campaigns are a list of their own (restored, deleted for good).
        queryClient.invalidateQueries({ queryKey: meKey("campaigns-archived") }),
        // The campaign's picture (chosen, taken off) on its overview and the dashboard's cards.
        queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "media", "picture") }),
        queryClient.invalidateQueries({ queryKey: meKey("campaign-pictures") }),
      ]);
    },
  },
  {
    // Translated names show wherever content is named: everything read of the campaign loads again.
    resource: "content-translations",
    invalidate: (message, queryClient) =>
      message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId) }) : undefined,
  },
  {
    // Pictures and files of every kind of content: links, covers, maps, lists of a campaign.
    resource: "media",
    invalidate: async (message, queryClient) => {
      if (!message.campaignId) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "media") }),
        // A campaign picture whose variant became ready shows on the dashboard's cards too.
        queryClient.invalidateQueries({ queryKey: meKey("campaign-pictures") }),
      ]);
    },
  },
];

/** Runs every handler of the message's resource; unknown resources (no page uses them yet) are ignored. */
export async function dispatchInvalidate(
  message: InvalidateMessage,
  handlers: readonly RealtimeHandler[],
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all(
    handlers
      .filter((handler) => handler.resource === message.resource)
      .map((handler) => handler.invalidate(message, queryClient)),
  );
}
