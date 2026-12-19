<script setup lang="ts">
/**
 * The list's dialog of one species: its body (`SpeciesContent`, also shown in peeks and pinned windows)
 * with "Bearbeiten" for those who may change it, and pinning it as a window (the dialog closes).
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import ContentLicenseNote from "@/modules/import-export/components/ContentLicenseNote.vue";
import LanguageVersionSwitch from "@/modules/import-export/components/LanguageVersionSwitch.vue";
import ContentOriginNote from "@/modules/import-export/components/ContentOriginNote.vue";

import { useSpeciesI18n } from "../i18n";
import { speciesQuery } from "../queries";
import SpeciesContent from "./SpeciesContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  speciesId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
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
  <ModalDialog
    v-model="open"
    :title="species?.name ?? t('species.dialog.title')"
    width="720px"
  >
    <template
      v-if="species"
      #actions
    >
      <LanguageVersionSwitch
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
    <template #footer>
      <span />
      <div class="flex flex-wrap gap-2">
        <BaseButton
          v-if="editTo && species?.view === 'FULL' && species.status !== 'ARCHIVED'"
          icon="aktion-bearbeiten"
          :to="editTo"
        >
          {{ t("species.actions.edit") }}
        </BaseButton>
        <BaseButton @click="open = false">
          {{ t("common.actions.close") }}
        </BaseButton>
      </div>
    </template>
  </ModalDialog>
</template>
