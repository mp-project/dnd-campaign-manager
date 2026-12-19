<script setup lang="ts">
/**
 * The list's dialog of one person: its body (`NpcContent`, also shown in peeks and pinned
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

import { npcQuery } from "../queries";
import NpcContent from "./NpcContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  npcId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => npcQuery(id, props.npcId));
const npc = computed(() => query.data.value);
// Persons named inside (relationships) don't open this person again.
provideContentChain(() => npc.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="npc?.name ?? t('npcs.dialog.title')"
    width="720px"
  >
    <template
      v-if="npc"
      #actions
    >
      <LanguageVersionSwitch
        :campaign-id="campaignId"
        :asset-id="npc.assetId"
      />
      <PinContentButton
        :asset-id="npc.assetId"
        asset-type="NPC"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="npc"
      :campaign-id="campaignId"
      :asset-id="npc.assetId"
    />
    <NpcContent
      :campaign-id="campaignId"
      :npc-id="npcId"
    />
    <ContentLicenseNote
      v-if="npc"
      :campaign-id="campaignId"
      :asset-id="npc.assetId"
    />
    <template #footer>
      <BaseButton
        v-if="editTo && npc?.view === 'FULL'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("npcs.actions.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
