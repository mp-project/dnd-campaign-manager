import { computed, type MaybeRefOrGetter, toValue } from "vue";

import type { PinnedWindow } from "@/core/content/pinnedContent";
import { useReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { kindOfHit, useSearchContentKinds } from "@/core/search/entries";

/** The kind (symbol, label, view) and current names of pinned windows, for heads and edge icons. */
export function usePinnedKinds(campaignId: MaybeRefOrGetter<string | null>, windows: MaybeRefOrGetter<readonly PinnedWindow[]>) {
  const { t } = useAppI18n();
  const kinds = useSearchContentKinds();
  const references = useReferences(campaignId, () => toValue(windows).map((entry) => entry.assetId));
  const kindOf = (entry: PinnedWindow) => kindOfHit(kinds, entry);
  return {
    kindOf,
    labelOf: (entry: PinnedWindow) => {
      const kind = kindOf(entry);
      return kind ? t(kind.label) : "";
    },
    nameOf: (entry: PinnedWindow) => {
      const state = references.get(entry.assetId);
      if (state?.available) return state.name;
      return state ? t("common.reference.unknown") : "…";
    },
    loaded: computed(() => !references.loading.value),
  };
}
