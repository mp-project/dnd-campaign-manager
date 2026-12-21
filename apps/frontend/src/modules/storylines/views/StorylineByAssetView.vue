<script setup lang="ts">
/**
 * Opens a search hit (`…/storylines/inhalt/:asset`): a storyline or one of its scenes, named by its
 * asset. Looks it up and replaces the address with its dialog.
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

import { listStorylines, listStorylineSections } from "../api";

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const { campaignId, segment } = useCurrentCampaign();
const failure = ref("");

onMounted(async () => {
  const asset = typeof route.params.asset === "string" ? parseRefSegment(route.params.asset)?.id : undefined;
  const id = campaignId.value;
  try {
    if (!asset || !id) {
      failure.value = t("errors.NOT_FOUND");
      return;
    }
    const params = { campaign: segment.value ?? "" };
    const storyline = (await listStorylines(id, { assetId: asset })).data[0];
    if (storyline) {
      await router.replace({ name: "campaign-storylines-storyline", params: { ...params, storyline: toRefSegment(storyline.id) } });
      return;
    }
    const section = (await listStorylineSections(id, { assetId: asset })).data[0];
    if (!section) {
      failure.value = t("errors.NOT_FOUND");
      return;
    }
    await router.replace({
      name: "campaign-storylines-section",
      params: { ...params, storyline: toRefSegment(section.storylineId), section: toRefSegment(section.id) },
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
