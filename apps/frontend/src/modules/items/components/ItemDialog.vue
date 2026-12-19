<script setup lang="ts">
/**
 * The list's window of one item: its body (`ItemContent`, also shown in peeks and pinned windows)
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

import { itemQuery } from "../queries";
import ItemContent from "./ItemContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  itemId: string;
  /** Where the editor is, for those who may change it; without it no edit tab. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => itemQuery(id, props.itemId));
const item = computed(() => query.data.value);
// References inside don't open this item again.
provideContentChain(() => item.value?.assetId);
</script>

<template>
  <ContentWindow
    v-model="open"
    :title="item?.name ?? t('items.dialog.title')"
    icon="nav-gegenstaende"
    :edit-to="!item || item.view === 'FULL' ? editTo : undefined"
  >
    <template
      v-if="item"
      #actions
    >
      <ContentLanguageToggle
        :campaign-id="campaignId"
        :asset-id="item.assetId"
      />
      <PinContentButton
        :asset-id="item.assetId"
        asset-type="ITEM"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="item"
      :campaign-id="campaignId"
      :asset-id="item.assetId"
    />
    <ItemContent
      :campaign-id="campaignId"
      :item-id="itemId"
    />
    <ContentLicenseNote
      v-if="item"
      :campaign-id="campaignId"
      :asset-id="item.assetId"
    />
  </ContentWindow>
</template>
