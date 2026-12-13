import { useQuery } from "@tanstack/vue-query";
import { computed, type Ref } from "vue";

import type { AssetCover } from "@/modules/media/api";
import { assetCoversQuery } from "@/modules/media/queries";

/** The portraits (covers) of the characters shown, in one request (a campaign has far fewer than the route's hundred). */
export function useCharacterPortraits(campaignId: Ref<string | null | undefined>, assetIds: Ref<readonly string[]>) {
  const covers = useQuery(
    computed(() => ({
      ...assetCoversQuery(campaignId.value ?? "", assetIds.value.slice(0, 100)),
      enabled: !!campaignId.value && assetIds.value.length > 0,
    })),
  );
  return (assetId: string): AssetCover | null => covers.data.value?.get(assetId) ?? null;
}
