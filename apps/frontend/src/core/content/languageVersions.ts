import { toRefSegment } from "@dnd/contracts";
import { useQueryClient } from "@tanstack/vue-query";
import { useRoute, useRouter } from "vue-router";

import { kindOfHit, useSearchContentKinds } from "@/core/search/entries";

import { contentOfAssetQuery, type FoundContent } from "./contentPeek";

type Version = { assetId: string; assetType: string };

/**
 * Opens another language version of content in the place of the one shown. `find` loads it ahead as
 * its module's view finds it, so the dialog, window or editor never stands empty in between.
 * `openHere` puts it into the address of the page (a list's dialog or an editor): the last id of the
 * address, and the ids before it the version names itself (`FoundContent.routeIds`). An editor with
 * unsaved input asks first, as for every other change of the address.
 */
export function useLanguageVersions() {
  const route = useRoute();
  const router = useRouter();
  const queryClient = useQueryClient();
  const kinds = useSearchContentKinds();

  async function find(campaignId: string, version: Version): Promise<FoundContent | null> {
    const view = kindOfHit(kinds, version)?.view;
    return view ? queryClient.fetchQuery<FoundContent | null>(contentOfAssetQuery(campaignId, version.assetId, view)) : null;
  }

  async function openHere(campaignId: string, version: Version): Promise<boolean> {
    const found = await find(campaignId, version);
    const own = [...(route.matched.at(-1)?.path.matchAll(/:(\w+)/g) ?? [])].at(-1)?.[1];
    if (!found || !own || !route.name) return false;
    const ids = { [own]: found.id, ...found.routeIds };
    const params = Object.fromEntries(
      Object.entries(ids).filter(([name]) => name in route.params).map(([name, id]) => [name, toRefSegment(id)]),
    );
    await router.replace({ name: route.name, params: { ...route.params, ...params }, query: route.query });
    return true;
  }

  return { find, openHere };
}
