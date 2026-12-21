import { useQuery } from "@tanstack/vue-query";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

import type { ContentOrigin } from "./api";
import { contentOriginsQuery } from "./queries";

/**
 * Where the content of a list or dialog came from (official package or marketplace package, the
 * version, changed here or not), one request for the ids shown; content made in the campaign has none.
 */
export function useContentOrigins(campaignId: MaybeRefOrGetter<string | null | undefined>, assetIds: MaybeRefOrGetter<readonly string[]>) {
  const query = useQuery(computed(() => contentOriginsQuery(toValue(campaignId) ?? "", toValue(campaignId) ? toValue(assetIds) : [])));
  const byAsset = computed(() => new Map((query.data.value ?? []).map((origin) => [origin.assetId, origin])));

  return { of: (assetId: string): ContentOrigin | undefined => byAsset.value.get(assetId) };
}
