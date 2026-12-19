<script setup lang="ts">
/**
 * The list's dialog of one quest: its body (`QuestContent`, also shown in peeks and pinned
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

import { questQuery } from "../queries";
import QuestContent from "./QuestContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  questId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => questQuery(id, props.questId));
const quest = computed(() => query.data.value);
// Persons, factions, places and items named inside don't open this quest again.
provideContentChain(() => quest.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="quest?.name ?? t('quests.dialog.title')"
    width="720px"
  >
    <template
      v-if="quest"
      #actions
    >
      <ContentLanguageToggle
        :campaign-id="campaignId"
        :asset-id="quest.assetId"
      />
      <PinContentButton
        :asset-id="quest.assetId"
        asset-type="QUEST"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="quest"
      :campaign-id="campaignId"
      :asset-id="quest.assetId"
    />
    <QuestContent
      :campaign-id="campaignId"
      :quest-id="questId"
    />
    <ContentLicenseNote
      v-if="quest"
      :campaign-id="campaignId"
      :asset-id="quest.assetId"
    />
    <template #footer>
      <BaseButton
        v-if="editTo && quest?.view === 'FULL'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("quests.actions.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
