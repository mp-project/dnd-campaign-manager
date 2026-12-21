import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { campaignFlagsQuery } from "@/modules/campaign-state/queries";
import type { ConditionNames } from "@/modules/storylines/conditions";
import type { EffectNames } from "@/modules/storylines/effects";
import { storylineQuery, storylineSectionQuery } from "@/modules/storylines/queries";

/** A scene at the table with its storyline, and the names its conditions and effects use. */
export function useSceneData(campaignId: () => string, scene: () => { storylineId: string; sectionId: string }) {
  const sectionQuery = useQuery(computed(() => storylineSectionQuery(campaignId(), scene().storylineId, scene().sectionId)));
  const storylineDetail = useQuery(computed(() => storylineQuery(campaignId(), scene().storylineId)));
  const flags = useCampaignQuery(campaignId, campaignFlagsQuery);

  const section = computed(() => sectionQuery.data.value ?? null);
  const storyline = computed(() => storylineDetail.data.value ?? null);
  const conditionNames = computed<ConditionNames | null>(() => {
    if (!storyline.value) return null;
    const own = section.value?.references ?? [];
    const known = new Set(own.map((reference) => reference.assetId));
    return {
      sections: storyline.value.sections,
      references: [...own, ...storyline.value.references.filter((reference) => !known.has(reference.assetId))],
      flags: flags.data.value ?? [],
    };
  });
  const effectNames = computed<EffectNames>(() => ({ references: section.value?.references ?? [], flags: flags.data.value ?? [] }));

  return {
    section,
    storyline,
    conditionNames,
    effectNames,
    loading: computed(() => sectionQuery.isPending.value),
    error: computed(() => sectionQuery.error.value),
  };
}
