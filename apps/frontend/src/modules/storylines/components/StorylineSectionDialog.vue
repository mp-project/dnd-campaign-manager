<script setup lang="ts">
/**
 * The list's window of one scene: its body (`StorylineSectionContent`, also shown in peeks and
 * pinned windows) with the editor as second tab for those who may change it, and pinning it as a window (the
 * dialog closes).
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import ContentWindow from "@/components/content/ContentWindow.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useAppI18n } from "@/core/i18n";

import { storylineSectionQuery } from "../queries";
import StorylineSectionContent from "./StorylineSectionContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  storylineId: string;
  sectionId: string;
  /** Where the editor is, for those who may change it; without it no edit tab. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => storylineSectionQuery(id, props.storylineId, props.sectionId));
const section = computed(() => query.data.value);
// What the scene names doesn't open the scene again.
provideContentChain(() => section.value?.assetId);
</script>

<template>
  <ContentWindow
    v-model="open"
    :title="section?.name ?? t('storylines.dialog.sceneTitle')"
    icon="nav-storylines"
    :edit-to="!section || (section.status !== 'ARCHIVED' && section.storyline.status !== 'ARCHIVED') ? editTo : undefined"
  >
    <template
      v-if="section"
      #actions
    >
      <PinContentButton
        :asset-id="section.assetId"
        asset-type="STORYLINE_SECTION"
        @pinned="open = false"
      />
    </template>
    <StorylineSectionContent
      :campaign-id="campaignId"
      :storyline-id="storylineId"
      :section-id="sectionId"
    />
  </ContentWindow>
</template>
