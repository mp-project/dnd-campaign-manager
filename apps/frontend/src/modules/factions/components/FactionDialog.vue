<script setup lang="ts">
/**
 * The list's dialog of one faction: its body (`FactionContent`, also shown in peeks and pinned
 * windows) with "Bearbeiten" for those who may change it, and pinning it as a window (the dialog
 * closes).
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

import { factionQuery } from "../queries";
import FactionContent from "./FactionContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  factionId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => factionQuery(id, props.factionId));
const faction = computed(() => query.data.value);
// Factions and persons named inside don't open this faction again.
provideContentChain(() => faction.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="faction?.name ?? t('factions.dialog.title')"
    width="720px"
  >
    <template
      v-if="faction"
      #actions
    >
      <LanguageVersionSwitch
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
    <template #footer>
      <BaseButton
        v-if="editTo && faction?.view === 'FULL'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("factions.actions.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
