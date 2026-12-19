<script setup lang="ts">
/**
 * The list's dialog of one background: its body (`BackgroundContent`, also shown in peeks and pinned windows)
 * with "Bearbeiten" for those who may change it, and pinning it as a window (the dialog closes).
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
import LanguageVersionSwitch from "@/modules/import-export/components/LanguageVersionSwitch.vue";
import ContentOriginNote from "@/modules/import-export/components/ContentOriginNote.vue";

import { backgroundQuery } from "../queries";
import BackgroundContent from "./BackgroundContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  backgroundId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => backgroundQuery(id, props.backgroundId));
const background = computed(() => query.data.value);
// References inside don't open this background again.
provideContentChain(() => background.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="background?.name ?? t('backgrounds.dialog.title')"
    width="720px"
  >
    <template
      v-if="background"
      #actions
    >
      <LanguageVersionSwitch
        :campaign-id="campaignId"
        :asset-id="background.assetId"
      />
      <PinContentButton
        :asset-id="background.assetId"
        asset-type="BACKGROUND"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="background"
      :campaign-id="campaignId"
      :asset-id="background.assetId"
    />
    <BackgroundContent
      :campaign-id="campaignId"
      :background-id="backgroundId"
    />
    <ContentLicenseNote
      v-if="background"
      :campaign-id="campaignId"
      :asset-id="background.assetId"
    />
    <template #footer>
      <BaseButton
        v-if="editTo && background?.view === 'FULL' && background.status !== 'ARCHIVED'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("backgrounds.editor.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
