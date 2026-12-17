import { track } from "@/core/telemetry/analytics";
import { toRefSegment } from "@dnd/contracts";
import { type RouteLocationRaw, useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useContentChain } from "@/core/content/contentChain";
import { openContentPeek } from "@/core/content/contentPeek";
import { kindOfHit, useSearchContentKinds } from "@/core/search/entries";

type Asset = { id: string; assetType: string; facet?: string | null };

/**
 * How a piece of campaign content opens: as a dialog over what is open where its module names a
 * `peek` (decision of 06.12.), else through the route its module names for the current view
 * (`content` in `defineFrontendModule`, `…/inhalt/:asset`). Mentions and the references of
 * dialogs open content this way; `canOpen` says whether a kind opens at all. Content already open
 * in the chain the reference comes from (`contentChain.ts`) doesn't open again.
 */
export function useContentOpener() {
  const route = useRoute();
  const router = useRouter();
  const kinds = useSearchContentKinds();
  const { campaignId } = useCurrentCampaign();
  const chain = useContentChain();

  const kindOf = (asset: { assetType: string; facet?: string | null }) => kindOfHit(kinds, asset);

  function routeOf(asset: Asset): RouteLocationRaw | null {
    const segment = route.params.campaign;
    const name = kindOf(asset)?.routes[route.meta.area === "player" ? "player" : "campaign"];
    if (!name || typeof segment !== "string") return null;
    return { name, params: { campaign: segment, asset: toRefSegment(asset.id) } };
  }

  function canOpen(asset: Asset): boolean {
    if (chain.value.includes(asset.id)) return false;
    return Boolean((kindOf(asset)?.view && campaignId.value) || routeOf(asset));
  }

  function open(asset: Asset): void {
    if (chain.value.includes(asset.id)) return;
    const kind = kindOf(asset);
    if (kind?.view && campaignId.value) {
      track("content_open", { track_id: "peek", track_detail: asset.assetType });
      openContentPeek({
        campaignId: campaignId.value,
        assetId: asset.id,
        assetType: asset.assetType,
        facet: asset.facet ?? null,
        chain: chain.value,
      });
      return;
    }
    const to = routeOf(asset);
    if (!to) return;
    track("content_open", { track_id: "page", track_detail: asset.assetType });
    void router.push(to);
  }

  return { routeOf, canOpen, open, kindOf };
}
