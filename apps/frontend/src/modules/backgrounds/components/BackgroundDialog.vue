<script setup lang="ts">
/**
 * The list's window of one background: its body (`BackgroundContent`, also shown in peeks and pinned windows)
 * with the editor as second tab for those who may change it, and pinning it as a window (the window closes).
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import ContentWindow from "@/components/content/ContentWindow.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useAppI18n } from "@/core/i18n";
import ContentLicenseNote from "@/modules/import-export/components/ContentLicenseNote.vue";
import ContentLanguageToggle from "@/modules/import-export/components/ContentLanguageToggle.vue";
import ContentOriginNote from "@/modules/import-export/components/ContentOriginNote.vue";

import { backgroundQuery } from "../queries";
import BackgroundContent from "./BackgroundContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  backgroundId: string;
  /** Where the editor is, for those who may change it; without it no edit tab. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => backgroundQuery(id, props.backgroundId));
const background = computed(() => query.data.value);
// References inside don't open this background again.
provideContentChain(() => background.value?.assetId);
</script>

<template>
  <ContentWindow
    v-model="open"
    :title="background?.name ?? t('backgrounds.dialog.title')"
    icon="nav-hintergruende"
    :edit-to="!background || (background.view === 'FULL' && background.status !== 'ARCHIVED') ? editTo : undefined"
  >
    <template
      v-if="background"
      #actions
    >
      <ContentLanguageToggle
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
  </ContentWindow>
</template>
