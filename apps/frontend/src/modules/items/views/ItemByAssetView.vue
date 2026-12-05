<script setup lang="ts">
/**
 * Opens the item of a search hit (`…/gegenstaende/inhalt/:asset`): the search names the asset, the
 * item pages the item. Looks it up among the items the viewer reads and replaces the address.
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

import { listItemCatalog } from "../api";

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const { campaignId, segment } = useCurrentCampaign();
const failure = ref("");

onMounted(async () => {
  const asset = typeof route.params.asset === "string" ? parseRefSegment(route.params.asset)?.id : undefined;
  const player = route.meta.area === "player";
  try {
    const page = asset && campaignId.value ? await listItemCatalog(campaignId.value, { assetId: asset, limit: 1 }) : null;
    const item = page?.data[0];
    if (!item) {
      failure.value = t("errors.NOT_FOUND");
      return;
    }
    await router.replace({
      name: player ? "player-items-item" : "campaign-items-item",
      params: { campaign: segment.value ?? "", item: toRefSegment(item.id) },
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
