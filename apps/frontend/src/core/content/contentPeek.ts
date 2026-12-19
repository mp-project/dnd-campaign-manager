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

/** Shows another language version in the peek, in the place of the one it shows. */
export function switchContentPeek(key: number, assetId: string): void {
  const index = stack.findIndex((entry) => entry.key === key);
  const entry = stack[index];
  if (entry) stack.splice(index, 1, { ...entry, assetId, chain: [...entry.chain.filter((id) => id !== entry.assetId && id !== assetId), assetId] });
}

export function closeContentPeek(key: number): void {
  const index = stack.findIndex((entry) => entry.key === key);
  // Closing one also closes what was opened from it.
  if (index >= 0) stack.splice(index);
}

export function closeAllContentPeeks(): void {
  stack.splice(0);
}

/** Content as its module found it. `routeIds`: what its editor's address names before it (the class of a subclass). */
export type FoundContent = { id: string; routeIds?: Record<string, string> };

/**
 * How a kind of content shows outside its own page: the module's body of its dialog (`body`, the
 * same building block the list's dialog wraps), found by asset among what the campaign may use
 * (`find`, the module's catalog keyed below `campaignKey(…, resource)` so realtime refreshes it).
 * Peeks show it in a dialog, pinned windows in theirs.
 */
export type ContentView = {
  resource: string;
  find: (campaignId: string, assetId: string) => Promise<FoundContent | null | undefined>;
  body: Component;
  /** The body's prop naming the content (`spellId`, `itemId` …). */
  idProp: string;
  /** Width of its peek (default 720px; short overviews are narrower). */
  width?: string;
};

export function defineContentView(view: ContentView): ContentView {
  return view;
}

/** One piece of content as its module's view finds it, for `useContentOfAsset` and for loading it ahead. */
export function contentOfAssetQuery(campaignId: string, assetId: string, view: ContentView) {
  return {
    queryKey: campaignKey(campaignId, view.resource, "of-asset", assetId),
    queryFn: async (): Promise<FoundContent | null> => (await view.find(campaignId, assetId)) ?? null,
    ...cachePolicy("content"),
  };
}

/** The content of an asset as a view finds it: `data` null when the viewer can't use it (any more). */
export function useContentOfAsset(
  campaignId: MaybeRefOrGetter<string>,
  assetId: MaybeRefOrGetter<string>,
  view: MaybeRefOrGetter<ContentView>,
) {
  return useQuery(computed(() => contentOfAssetQuery(toValue(campaignId), toValue(assetId), toValue(view))));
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
