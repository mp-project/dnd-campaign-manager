<script setup lang="ts">
/**
 * The list's dialog of one class: its body (`ClassContent`, also shown in peeks and pinned
 * windows) and pinning it as a window (the dialog closes).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useAppI18n } from "@/core/i18n";

import { classQuery } from "../queries";
import ClassContent from "./ClassContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  classId: string;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => classQuery(id, props.classId));
const item = computed(() => query.data.value);
// References inside don't open this class again.
provideContentChain(() => item.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="item?.name ?? t('classes.dialog.title')"
    width="760px"
  >
    <template
      v-if="item"
      #actions
    >
      <PinContentButton
        :asset-id="item.assetId"
        asset-type="CLASS"
        @pinned="open = false"
      />
    </template>
    <ClassContent
      :campaign-id="campaignId"
      :class-id="classId"
    />
    <template #footer>
      <span />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
