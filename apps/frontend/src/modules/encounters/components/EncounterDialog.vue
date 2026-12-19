<script setup lang="ts">
/**
 * The list's window of one encounter: its body (`EncounterContent`, also shown in peeks and pinned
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

import { encounterQuery } from "../queries";
import EncounterContent from "./EncounterContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  encounterId: string;
  /** Where the editor is, for those who may change it; without it no edit tab. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => encounterQuery(id, props.encounterId));
const encounter = computed(() => query.data.value);
// Places, persons, monsters, items and subjects named inside don't open this encounter again.
provideContentChain(() => encounter.value?.assetId);
</script>

<template>
  <ContentWindow
    v-model="open"
    :title="encounter?.name ?? t('encounters.dialog.title')"
    icon="nav-encounter"
    :edit-to="!encounter || encounter.view === 'FULL' ? editTo : undefined"
  >
    <template
      v-if="encounter"
      #actions
    >
      <ContentLanguageToggle
        :campaign-id="campaignId"
        :asset-id="encounter.assetId"
      />
      <PinContentButton
        :asset-id="encounter.assetId"
        asset-type="ENCOUNTER"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="encounter"
      :campaign-id="campaignId"
      :asset-id="encounter.assetId"
    />
    <EncounterContent
      :campaign-id="campaignId"
      :encounter-id="encounterId"
    />
    <ContentLicenseNote
      v-if="encounter"
      :campaign-id="campaignId"
      :asset-id="encounter.assetId"
    />
  </ContentWindow>
</template>
