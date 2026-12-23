import { toRefSegment } from "@dnd/contracts";
import { useQueryClient } from "@tanstack/vue-query";
import { useRouter } from "vue-router";

import { campaignKey } from "@/core/api/queryClient";
import { endViewAs, startViewAs, viewAsQueryOf } from "@/core/campaign/viewAs";

type CampaignRef = { id: string; slug: string };

/**
 * Opening a campaign through a player's eyes (`@/core/campaign/viewAs`) in a tab of its own, and
 * switching or leaving that view in the tab that shows it.
 */
export function useViewAsActions() {
  const router = useRouter();
  const queryClient = useQueryClient();

  /** A new tab with the player view (`name`: a route of the player area, its overview by default). */
  function open(campaign: CampaignRef, player: string, name = "player-overview"): void {
    const target = router.resolve({ name, params: { campaign: toRefSegment(campaign.id, campaign.slug) }, query: viewAsQueryOf(player) });
    globalThis.open(target.href, "_blank", "noopener");
  }

  /** The players' board as every player sees it, in a window of its own for a second screen. */
  function present(campaign: CampaignRef): void {
    const target = router.resolve({
      name: "player-board-presentation",
      params: { campaign: toRefSegment(campaign.id, campaign.slug) },
      query: viewAsQueryOf("players"),
    });
    globalThis.open(target.href, `questaria-board-${campaign.id}`, "popup,width=1280,height=800");
  }

  async function change(campaignId: string, player: string): Promise<void> {
    if (startViewAs(campaignId, player)) await queryClient.resetQueries({ queryKey: campaignKey(campaignId) });
  }

  /** Back to the own view, at the campaign's overview. */
  async function leave(campaign: CampaignRef): Promise<void> {
    endViewAs();
    await queryClient.resetQueries({ queryKey: campaignKey(campaign.id) });
    await router.push(`/k/${toRefSegment(campaign.id, campaign.slug)}`);
  }

  return { open, present, change, leave };
}
