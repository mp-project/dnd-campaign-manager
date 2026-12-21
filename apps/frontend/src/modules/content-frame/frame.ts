import { useQuery } from "@tanstack/vue-query";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { isApiError } from "@/core/api/errors";
import type { ContentView } from "@/core/content/contentPeek";

import { contentFrameQuery } from "./queries";

/** What surrounds a piece of content (`contentFrameQuery`), shared by all parts of its window; nothing while an id is missing. */
export function useContentFrame(campaignId: MaybeRefOrGetter<string | null | undefined>, assetId: MaybeRefOrGetter<string | null | undefined>) {
  return useQuery(
    computed(() => {
      const [campaign, asset] = [toValue(campaignId), toValue(assetId)];
      return { ...contentFrameQuery(campaign ?? "", asset ?? ""), enabled: !!campaign && !!asset };
    }),
  );
}

/** The cover of a piece of content; null without one the viewer may see. */
export function useContentCover(campaignId: MaybeRefOrGetter<string | null | undefined>, assetId: MaybeRefOrGetter<string | null | undefined>) {
  const frame = useContentFrame(campaignId, assetId);
  return computed(() => frame.data.value?.cover ?? null);
}

/** Content a window shows, by its asset: the id its body takes, its name, and whether it is gone for the viewer. */
export function useFramedContent(campaignId: MaybeRefOrGetter<string>, assetId: MaybeRefOrGetter<string>, view: MaybeRefOrGetter<ContentView | null>) {
  const frame = useContentFrame(campaignId, assetId);
  return {
    contentId: computed(() => {
      const found = frame.data.value;
      return found ? (toValue(view)?.byAsset ? found.assetId : found.contentId) : null;
    }),
    name: computed(() => frame.data.value?.name),
    /** Nothing to show and no use waiting: gone, or never loaded. */
    failed: computed(() => frame.isError.value && (!frame.data.value || contentGone(frame.error.value))),
    gone: computed(() => contentGone(frame.error.value)),
  };
}

/**
 * Whether an error means content is gone for the viewer: deleted, or no longer readable (403/404).
 * A network or server error doesn't: the window keeps what it showed and the query tries again.
 */
export function contentGone(error: unknown): boolean {
  return isApiError(error) && (error.status === 403 || error.status === 404);
}
