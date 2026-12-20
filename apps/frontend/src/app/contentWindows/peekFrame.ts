import { computed, watch } from "vue";

import { provideContentChain } from "@/core/content/contentChain";
import { type ContentView, type PeekEntry, useContentOfAsset } from "@/core/content/contentPeek";
import { usePinnedContent } from "@/core/content/pinnedContent";
import { useReferences } from "@/core/content/references";

/**
 * What every frame around a peek needs (dialog, window beside the page): the content found by its
 * asset, its current name, whether it can be pinned (on the pages of its campaign). Inside, the chain
 * it was opened from holds, so nothing links back to what is already open. `missing` is called for
 * content the viewer can't use (any more).
 */
export function usePeekFrame(entry: () => PeekEntry, view: () => ContentView, missing: () => void) {
  const pins = usePinnedContent();
  provideContentChain(() => entry().chain);
  const found = useContentOfAsset(() => entry().campaignId, () => entry().assetId, view);
  const references = useReferences(() => entry().campaignId, () => [entry().assetId]);
  watch(
    () => found.data.value === null || found.isError.value,
    (gone) => {
      if (gone) missing();
    },
    { immediate: true },
  );
  return {
    content: found.data,
    title: computed(() => {
      const state = references.get(entry().assetId);
      return state?.available ? state.name : "…";
    }),
    canPin: computed(() => pins.campaignId === entry().campaignId),
  };
}
