import { computed, watch } from "vue";

import { provideContentChain } from "@/core/content/contentChain";
import type { ContentView, PeekEntry } from "@/core/content/contentPeek";
import { usePinnedContent } from "@/core/content/pinnedContent";
import { useFramedContent } from "@/modules/content-frame/frame";

/**
 * What every frame around a peek needs (dialog, window beside the page): the content found by its
 * asset, its current name, whether it can be pinned (on the pages of its campaign). Inside, the chain
 * it was opened from holds, so nothing links back to what is already open. `missing` is called for
 * content the viewer can't use (any more).
 */
export function usePeekFrame(entry: () => PeekEntry, view: () => ContentView, missing: () => void) {
  const pins = usePinnedContent();
  provideContentChain(() => entry().chain);
  const { contentId, name, failed } = useFramedContent(() => entry().campaignId, () => entry().assetId, view);
  watch(
    failed,
    (gone) => {
      if (gone) missing();
    },
    { immediate: true },
  );
  return {
    contentId,
    title: computed(() => name.value ?? "…"),
    canPin: computed(() => pins.campaignId === entry().campaignId),
  };
}
