<script setup lang="ts">
/**
 * The list's dialog of one class: its body (`ClassContent`, also shown in peeks and pinned
 * windows), "Bearbeiten" for those who may change it, and pinning it as a window (the dialog closes).
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useAppI18n } from "@/core/i18n";
import ContentLicenseNote from "@/modules/import-export/components/ContentLicenseNote.vue";
import ContentLanguageToggle from "@/modules/import-export/components/ContentLanguageToggle.vue";
import ContentOriginNote from "@/modules/import-export/components/ContentOriginNote.vue";

import { classQuery } from "../queries";
import ClassContent from "./ClassContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  classId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
  /** Where a subclass is written (null: a new one), for those who may change subclasses; with it the body manages them. */
  subclassEditTo?: (subclassId: string | null) => RouteLocationRaw;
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
      <ContentLanguageToggle
        :campaign-id="campaignId"
        :asset-id="item.assetId"
      />
      <PinContentButton
        :asset-id="item.assetId"
        asset-type="CLASS"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="item"
      :campaign-id="campaignId"
      :asset-id="item.assetId"
    />
    <ClassContent
      :campaign-id="campaignId"
      :class-id="classId"
      :subclass-edit-to="subclassEditTo"
    />
    <ContentLicenseNote
      v-if="item"
      :campaign-id="campaignId"
      :asset-id="item.assetId"
    />
    <template #footer>
      <span />
      <div class="flex flex-wrap gap-2">
        <BaseButton
          v-if="editTo && item?.view === 'FULL' && item.status !== 'ARCHIVED'"
          icon="aktion-bearbeiten"
          :to="editTo"
        >
          {{ t("classes.actions.edit") }}
        </BaseButton>
        <BaseButton @click="open = false">
          {{ t("common.actions.close") }}
        </BaseButton>
      </div>
    </template>
  </ModalDialog>
</template>
