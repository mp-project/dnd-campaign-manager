<script setup lang="ts">
/**
 * The list's dialog of one place: its body (`LocationContent`, also shown in peeks and pinned
 * windows) and pinning it as a window (the dialog closes).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useAppI18n } from "@/core/i18n";

import { locationQuery } from "../queries";
import LocationContent from "./LocationContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  locationId: string;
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
      <PinContentButton
        :asset-id="place.assetId"
        asset-type="LOCATION"
        @pinned="open = false"
      />
    </template>
    <LocationContent
      :campaign-id="campaignId"
      :location-id="locationId"
    />
    <template #footer>
      <span />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
