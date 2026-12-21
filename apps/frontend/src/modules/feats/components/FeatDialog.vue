<script setup lang="ts">
/**
 * The list's window of one feat: its body (`FeatContent`, also shown in peeks and pinned windows)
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

import { featQuery } from "../queries";
import FeatContent from "./FeatContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  featId: string;
  /** Where the editor is, for those who may change it; without it no edit tab. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => featQuery(id, props.featId));
const feat = computed(() => query.data.value);
// References inside don't open this feat again.
provideContentChain(() => feat.value?.assetId);
</script>

<template>
  <ContentWindow
    v-model="open"
    :title="feat?.name ?? t('feats.dialog.title')"
    icon="nav-talente"
    :edit-to="!feat || (feat.view === 'FULL' && feat.status !== 'ARCHIVED') ? editTo : undefined"
  >
    <template
      v-if="feat"
      #actions
    >
      <ContentLanguageToggle
        :campaign-id="campaignId"
        :asset-id="feat.assetId"
      />
      <PinContentButton
        :asset-id="feat.assetId"
        asset-type="FEAT"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="feat"
      :campaign-id="campaignId"
      :asset-id="feat.assetId"
    />
    <FeatContent
      :campaign-id="campaignId"
      :feat-id="featId"
    />
    <ContentLicenseNote
      v-if="feat"
      :campaign-id="campaignId"
      :asset-id="feat.assetId"
    />
  </ContentWindow>
</template>
