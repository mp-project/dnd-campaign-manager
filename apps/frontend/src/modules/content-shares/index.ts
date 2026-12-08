import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

/**
 * Shares reveal story content (places, later persons and factions) to players. No page of its own:
 * the content's editor sets who sees it, its list shows it. Modules whose player lists depend on
 * shares listen to `content-shares` themselves.
 */
export const contentSharesModule = defineFrontendModule({
  name: "content-shares",
  realtime: [
    {
      resource: "content-shares",
      invalidate: (message, queryClient) =>
        message.campaignId
          ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "content-shares") })
          : undefined,
    },
  ],
});
