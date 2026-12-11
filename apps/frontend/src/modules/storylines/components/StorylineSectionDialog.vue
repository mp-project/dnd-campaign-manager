<script setup lang="ts">
/**
 * The list's dialog of one scene: its body (`StorylineSectionContent`, also shown in peeks and
 * pinned windows) and pinning it as a window (the dialog closes).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useAppI18n } from "@/core/i18n";

import { storylineSectionQuery } from "../queries";
import StorylineSectionContent from "./StorylineSectionContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; storylineId: string; sectionId: string }>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => storylineSectionQuery(id, props.storylineId, props.sectionId));
const section = computed(() => query.data.value);
// What the scene names doesn't open the scene again.
provideContentChain(() => section.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="section?.name ?? t('storylines.dialog.sceneTitle')"
    width="720px"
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
    <template #footer>
      <span />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
