<script setup lang="ts">
/**
 * The list's dialog of one spell: its body (`SpellContent`, also shown in peeks and pinned windows)
 * with "Bearbeiten" for those who may change it, and pinning it as a window (the dialog closes).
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

import { spellQuery } from "../queries";
import SpellContent from "./SpellContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  spellId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => spellQuery(id, props.spellId));
const spell = computed(() => query.data.value);
// References inside don't open this spell again.
provideContentChain(() => spell.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="spell?.name ?? t('spells.dialog.title')"
    width="720px"
  >
    <template
      v-if="spell"
      #actions
    >
      <LanguageVersionSwitch
        :campaign-id="campaignId"
        :asset-id="spell.assetId"
      />
      <PinContentButton
        :asset-id="spell.assetId"
        asset-type="SPELL"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="spell"
      :campaign-id="campaignId"
      :asset-id="spell.assetId"
    />
    <SpellContent
      :campaign-id="campaignId"
      :spell-id="spellId"
    />
    <ContentLicenseNote
      v-if="spell"
      :campaign-id="campaignId"
      :asset-id="spell.assetId"
    />
    <template #footer>
      <BaseButton
        v-if="editTo && spell?.view === 'FULL' && spell.status !== 'ARCHIVED'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("spells.editor.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
