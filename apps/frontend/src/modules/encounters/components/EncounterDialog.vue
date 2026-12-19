<script setup lang="ts">
/**
 * The list's dialog of one encounter: its body (`EncounterContent`, also shown in peeks and pinned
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
import ContentLanguageToggle from "@/modules/import-export/components/ContentLanguageToggle.vue";
import ContentOriginNote from "@/modules/import-export/components/ContentOriginNote.vue";

import { encounterQuery } from "../queries";
import EncounterContent from "./EncounterContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  encounterId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => encounterQuery(id, props.encounterId));
const encounter = computed(() => query.data.value);
// Places, persons, monsters, items and subjects named inside don't open this encounter again.
provideContentChain(() => encounter.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="encounter?.name ?? t('encounters.dialog.title')"
    width="720px"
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
    <template #footer>
      <BaseButton
        v-if="editTo && encounter?.view === 'FULL'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("encounters.actions.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
