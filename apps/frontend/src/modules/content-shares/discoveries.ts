import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";

import { contentSharesQuery, revealedSharesQuery } from "./queries";

/** The kinds of story content the discoveries page filters by, with their address word (`?art=`). */
export const DISCOVERY_KINDS = [
  { slug: "orte", assetType: "LOCATION" },
  { slug: "personen", assetType: "NPC" },
  { slug: "fraktionen", assetType: "FACTION" },
  { slug: "quests", assetType: "QUEST" },
  { slug: "encounter", assetType: "ENCOUNTER" },
  { slug: "monster", assetType: "MONSTER" },
] as const;

/** One piece of content a share reveals, with since when. */
export type Discovery = {
  id: string;
  asset: { id: string; assetType: string; title: string };
  /** When it was revealed (the share's start; for game master and editors when it was made). */
  at: string;
};

/**
 * What the player view lists as discovered, newest first. A player gets what reached them (the
 * player view of their shares); game master and editors looking at the player view get every
 * share of the campaign, since none of them is "theirs".
 */
export function useDiscoveries(campaignId: MaybeRefOrGetter<string>) {
  const { role } = useCurrentCampaign();
  const player = computed(() => role.value === "PLAYER");
  const revealed = useCampaignQuery(() => toValue(campaignId), revealedSharesQuery, () => player.value);
  const all = useCampaignQuery(() => toValue(campaignId), contentSharesQuery, () => !player.value);
  const source = computed(() => (player.value ? revealed : all));

  const discoveries = computed<Discovery[]>(() =>
    player.value
      ? (revealed.data.value ?? []).map((share) => ({ id: share.id, asset: share.asset, at: share.revealedAt }))
      : [...(all.data.value?.values() ?? [])]
          .map((share) => ({ id: share.id, asset: share.asset, at: share.createdAt }))
          .sort((left, right) => right.at.localeCompare(left.at)),
  );

  return {
    player,
    discoveries,
    pending: computed(() => source.value.isPending.value),
    failure: computed(() => (source.value.isError.value ? source.value.error.value : null)),
  };
}
