<script setup lang="ts">
/**
 * The list's window of one faction: its body (`FactionContent`, also shown in peeks and pinned
 * windows) with the editor as second tab for those who may change it, and pinning it as a window (the window
 * closes).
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

import { factionQuery } from "../queries";
import FactionContent from "./FactionContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  factionId: string;
  /** Where the editor is, for those who may change it; without it no edit tab. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => factionQuery(id, props.factionId));
const faction = computed(() => query.data.value);
// Factions and persons named inside don't open this faction again.
provideContentChain(() => faction.value?.assetId);
</script>

<template>
  <ContentWindow
    v-model="open"
    :title="faction?.name ?? t('factions.dialog.title')"
    icon="nav-fraktionen"
    :edit-to="!faction || faction.view === 'FULL' ? editTo : undefined"
  >
    <template
      v-if="faction"
      #actions
    >
      <ContentLanguageToggle
        :campaign-id="campaignId"
        :asset-id="faction.assetId"
      />
      <PinContentButton
        :asset-id="faction.assetId"
        asset-type="FACTION"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="faction"
      :campaign-id="campaignId"
      :asset-id="faction.assetId"
    />
    <FactionContent
      :campaign-id="campaignId"
      :faction-id="factionId"
    />
    <ContentLicenseNote
      v-if="faction"
      :campaign-id="campaignId"
      :asset-id="faction.assetId"
    />
  </ContentWindow>
</template>
