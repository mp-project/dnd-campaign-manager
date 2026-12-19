<script setup lang="ts">
/**
 * The list's window of one species: its body (`SpeciesContent`, also shown in peeks and pinned windows)
 * with the editor as second tab for those who may change it, and pinning it as a window (the window closes).
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import ContentWindow from "@/components/content/ContentWindow.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import ContentLicenseNote from "@/modules/import-export/components/ContentLicenseNote.vue";
import ContentLanguageToggle from "@/modules/import-export/components/ContentLanguageToggle.vue";
import ContentOriginNote from "@/modules/import-export/components/ContentOriginNote.vue";

import { useSpeciesI18n } from "../i18n";
import { speciesQuery } from "../queries";
import SpeciesContent from "./SpeciesContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  speciesId: string;
  /** Where the editor is, for those who may change it; without it no edit tab. */
  editTo?: RouteLocationRaw;
  /**
   * Where a variant is written (null: a new one in `group`), for those who may change the species;
   * with it the body manages the variants.
   */
  variantEditTo?: (variantId: string | null, group?: string) => RouteLocationRaw;
}>();

const { t } = useSpeciesI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => speciesQuery(id, props.speciesId));
const species = computed(() => query.data.value);
// References inside don't open this species again.
provideContentChain(() => species.value?.assetId);
</script>

<template>
  <ContentWindow
    v-model="open"
    :title="species?.name ?? t('species.dialog.title')"
    icon="nav-spezies"
    :edit-to="!species || (species.view === 'FULL' && species.status !== 'ARCHIVED') ? editTo : undefined"
  >
    <template
      v-if="species"
      #actions
    >
      <ContentLanguageToggle
        :campaign-id="campaignId"
        :asset-id="species.assetId"
      />
      <PinContentButton
        :asset-id="species.assetId"
        asset-type="SPECIES"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="species"
      :campaign-id="campaignId"
      :asset-id="species.assetId"
    />
    <SpeciesContent
      :campaign-id="campaignId"
      :species-id="speciesId"
      :variant-edit-to="variantEditTo"
    />
    <ContentLicenseNote
      v-if="species"
      :campaign-id="campaignId"
      :asset-id="species.assetId"
    />
  </ContentWindow>
</template>
