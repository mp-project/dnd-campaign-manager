import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

/**
 * The state of a campaign's game that isn't content; for now its story flags ("Story-Merker"),
 * which storylines name in conditions and effects. Game master and editors only.
 */
export const campaignStateModule = defineFrontendModule({
  name: "campaign-state",
  realtime: [
    {
      resource: "campaign-state",
      invalidate: (message, queryClient) =>
        message.campaignId
          ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "campaign-state") })
          : undefined,
    },
  ],
});
