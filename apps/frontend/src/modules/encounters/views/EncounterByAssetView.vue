<script setup lang="ts">
/**
 * Opens the encounter of a search hit (`…/encounter/inhalt/:asset`): the search names the asset, the encounter
 * pages the encounter. Looks it up among the encounters the viewer reads and replaces the address.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

import { listEncounters } from "../api";

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const { campaignId, segment } = useCurrentCampaign();
const failure = ref("");

onMounted(async () => {
  const asset = typeof route.params.asset === "string" ? parseRefSegment(route.params.asset)?.id : undefined;
  const player = route.meta.area === "player";
  try {
    const found = asset && campaignId.value ? (await listEncounters(campaignId.value, { assetId: asset })).data[0] : undefined;
    if (!found) {
      failure.value = t("errors.NOT_FOUND");
      return;
    }
    await router.replace({
      name: player ? "player-encounters-encounter" : "campaign-encounters-encounter",
      params: { campaign: segment.value ?? "", encounter: toRefSegment(found.id) },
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
