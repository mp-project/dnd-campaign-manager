import { isApiError } from "@/core/api/errors";
import { useQuery } from "@tanstack/vue-query";
import { type Component, computed, type MaybeRefOrGetter, shallowReactive, toValue } from "vue";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

/**
 * Referenced content opens over what is open (decision of 06.12.): a dialog on top of the dialog
 * or page, closing leads back. Every kind of content names how it shows as `view` in its `content`
 * entry (`defineContentView`); `ContentPeekHost` (in `App.vue`) shows the stack. Going to another
 * page closes them all. Each peek remembers the chain of content it was opened from
 * (`contentChain.ts`), so nothing in it links back to what is already open.
 */
export type PeekEntry = {
  key: number;
  campaignId: string;
  assetId: string;
  assetType: string;
  facet?: string | null;
  /** The open content it was opened from, ending with its own asset. */
  chain: readonly string[];
};

const stack = shallowReactive<PeekEntry[]>([]);
let next = 0;

export const contentPeeks: readonly PeekEntry[] = stack;

export function openContentPeek(entry: Omit<PeekEntry, "key" | "chain"> & { chain?: readonly string[] }): void {
  const from = (entry.chain ?? []).filter((id) => id !== entry.assetId);
  stack.push({ ...entry, chain: [...from, entry.assetId], key: next++ });
}

export function closeContentPeek(key: number): void {
  const index = stack.findIndex((entry) => entry.key === key);
  // Closing one also closes what was opened from it.
  if (index >= 0) stack.splice(index);
}

export function closeAllContentPeeks(): void {
  stack.splice(0);
}

/**
 * How a kind of content shows outside its own page: the module's body of its dialog (`body`, the
 * same building block the list's dialog wraps), found by asset among what the campaign may use
 * (`find`, the module's catalog keyed below `campaignKey(…, resource)` so realtime refreshes it).
 * Peeks show it in a dialog, pinned windows in theirs.
 */
export type ContentView = {
  resource: string;
  find: (campaignId: string, assetId: string) => Promise<{ id: string } | null | undefined>;
  body: Component;
  /** The body's prop naming the content (`spellId`, `itemId` …). */
  idProp: string;
  /** Width of its peek (default 720px; short overviews are narrower). */
  width?: string;
};

export function defineContentView(view: ContentView): ContentView {
  return view;
}

/** The content of an asset as a view finds it: `data` null when the viewer can't use it (any more). */
export function useContentOfAsset(
  campaignId: MaybeRefOrGetter<string>,
  assetId: MaybeRefOrGetter<string>,
  view: MaybeRefOrGetter<ContentView>,
) {
  return useQuery(
    computed(() => {
      const kind = toValue(view);
      const campaign = toValue(campaignId);
      const asset = toValue(assetId);
      return {
        queryKey: campaignKey(campaign, kind.resource, "of-asset", asset),
        queryFn: async () => (await kind.find(campaign, asset)) ?? null,
        ...cachePolicy("content"),
      };
    }),
  );
}

/**
 * Whether content a window shows is gone for the viewer: deleted, or no longer readable (403/404).
 * A network or server error isn't: the window keeps what it showed and the query tries again.
 */
export function contentGone(found: { data: { value: unknown }; error: { value: unknown } }): boolean {
  if (found.data.value === null) return true;
  const error = found.error.value;
  return isApiError(error) && (error.status === 403 || error.status === 404);
}
