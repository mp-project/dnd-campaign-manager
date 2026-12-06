<script setup lang="ts">
/**
 * Opens the species of a search hit (`…/spezies/inhalt/:asset`): the search names the asset,
 * the species pages the species. Looks it up among the species the viewer reads
 * and replaces the address.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";

import { listSpeciesCatalog } from "../api";
import { useSpeciesI18n } from "../i18n";

const { t } = useSpeciesI18n();
const route = useRoute();
const router = useRouter();
const { campaignId, segment } = useCurrentCampaign();
const failure = ref("");

onMounted(async () => {
  const asset = typeof route.params.asset === "string" ? parseRefSegment(route.params.asset)?.id : undefined;
  const player = route.meta.area === "player";
  try {
    const page = asset && campaignId.value ? await listSpeciesCatalog(campaignId.value, { assetId: asset, limit: 1 }) : null;
    const species = page?.data[0];
    if (!species) {
      failure.value = t("errors.NOT_FOUND");
      return;
    }
    await router.replace({
      name: player ? "player-species-species" : "campaign-species-species",
      params: { campaign: segment.value ?? "", species: toRefSegment(species.id) },
    });
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  }
});
</script>

<template>
  <InfoNote
    v-if="failure"
    tone="danger"
  >
    {{ failure }}
  </InfoNote>
  <SkeletonSwitch
    v-else
    loading
  >
    <template #skeleton>
      <ListSkeleton :rows="1" />
    </template>
  </SkeletonSwitch>
</template>
