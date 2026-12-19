<script setup lang="ts">
/**
 * The list's dialog of one place: its body (`LocationContent`, also shown in peeks and pinned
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

import { locationQuery } from "../queries";
import LocationContent from "./LocationContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  locationId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => locationQuery(id, props.locationId));
const place = computed(() => query.data.value);
// Places named inside (path, ways) don't open this place again.
provideContentChain(() => place.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="place?.name ?? t('locations.dialog.title')"
    width="720px"
  >
    <template
      v-if="place"
      #actions
    >
      <LanguageVersionSwitch
        :campaign-id="campaignId"
        :asset-id="place.assetId"
      />
      <PinContentButton
        :asset-id="place.assetId"
        asset-type="LOCATION"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="place"
      :campaign-id="campaignId"
      :asset-id="place.assetId"
    />
    <LocationContent
      :campaign-id="campaignId"
      :location-id="locationId"
    />
    <ContentLicenseNote
      v-if="place"
      :campaign-id="campaignId"
      :asset-id="place.assetId"
    />
    <template #footer>
      <BaseButton
        v-if="editTo && place?.view === 'FULL'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("locations.actions.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
