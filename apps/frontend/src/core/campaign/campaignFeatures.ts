import { type QueryKey, useQueries, type UseQueryOptions } from "@tanstack/vue-query";
import { computed, type InjectionKey, inject } from "vue";

import type { FrontendModule } from "@/core/modules";

import { useCurrentCampaign } from "./campaign";

/**
 * A part of a campaign the game master switches on or off (the reputation …), or a state it is in (a running session). The module owning
 * the switch names the query telling it (`query`) and how its answer says "on" (`enabled`); navigation
 * entries and search entries naming the feature show only while it is on in the current campaign.
 */
export type CampaignFeature = {
  id: string;
  /** Query options as `queryOptions` builds them (key, fetch, cache rule). */
  query: (campaignId: string) => { queryKey: QueryKey };
  enabled: (data: never, campaignId: string) => boolean;
};

/** The modules' campaign features, provided once in `main.ts`. */
export const CAMPAIGN_FEATURES: InjectionKey<readonly CampaignFeature[]> = Symbol("campaignFeatures");

export function campaignFeaturesOf(modules: readonly FrontendModule[]): CampaignFeature[] {
  return modules.flatMap((module) => module.features ?? []);
}

/** Whether a feature is on in the current campaign; off while unknown (no campaign, still loading, failed). */
export function useCampaignFeatures() {
  const features = inject(CAMPAIGN_FEATURES, []);
  const { campaignId } = useCurrentCampaign();
  const results = useQueries({
    queries: computed(() => {
      const id = campaignId.value;
      // Each module types its own query; here only their answers are read.
      return id ? features.map((feature) => feature.query(id) as UseQueryOptions) : [];
    }),
  });
  return {
    isOn: (id: string): boolean => {
      const index = features.findIndex((feature) => feature.id === id);
      const data = results.value[index]?.data;
      return index >= 0 && data !== undefined && !!campaignId.value && features[index]!.enabled(data as never, campaignId.value);
    },
  };
}
