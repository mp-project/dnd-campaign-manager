<script setup lang="ts">
/**
 * The list's window of one place: its body (`LocationContent`, also shown in peeks and pinned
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

import { locationQuery } from "../queries";
import LocationContent from "./LocationContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  locationId: string;
  /** Where the editor is, for those who may change it; without it no edit tab. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => locationQuery(id, props.locationId));
const place = computed(() => query.data.value);
// Places named inside (path, ways) don't open this place again.
provideContentChain(() => place.value?.assetId);
</script>

<template>
  <ContentWindow
    v-model="open"
    :title="place?.name ?? t('locations.dialog.title')"
    icon="nav-orte"
    :edit-to="!place || place.view === 'FULL' ? editTo : undefined"
  >
    <template
      v-if="place"
      #actions
    >
      <ContentLanguageToggle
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
  </ContentWindow>
</template>
