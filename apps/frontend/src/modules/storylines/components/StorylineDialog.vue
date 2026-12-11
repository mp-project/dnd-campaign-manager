<script setup lang="ts">
/**
 * The list's dialog of one storyline: its body (`StorylineContent`, also shown in peeks and pinned
 * windows) and pinning it as a window (the dialog closes).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useAppI18n } from "@/core/i18n";

import { storylineQuery } from "../queries";
import StorylineContent from "./StorylineContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; storylineId: string }>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => storylineQuery(id, props.storylineId));
const storyline = computed(() => query.data.value);
// Scenes named inside don't open this storyline again.
provideContentChain(() => storyline.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="storyline?.name ?? t('storylines.dialog.title')"
    width="760px"
  >
    <template
      v-if="storyline"
      #actions
    >
      <PinContentButton
        :asset-id="storyline.assetId"
        asset-type="STORYLINE"
        @pinned="open = false"
      />
    </template>
    <StorylineContent
      :campaign-id="campaignId"
      :storyline-id="storylineId"
    />
    <template #footer>
      <span />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
