<script setup lang="ts">
/**
 * The list's dialog of one monster: its body (`MonsterContent`, also shown in peeks and pinned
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

import { monsterQuery } from "../queries";
import MonsterContent from "./MonsterContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  monsterId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => monsterQuery(id, props.monsterId));
const monster = computed(() => query.data.value);
// Items named inside (loot) and links don't open this monster again.
provideContentChain(() => monster.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="monster?.name ?? t('monsters.dialog.title')"
    width="760px"
  >
    <template
      v-if="monster"
      #actions
    >
      <LanguageVersionSwitch
        :campaign-id="campaignId"
        :asset-id="monster.assetId"
      />
      <PinContentButton
        :asset-id="monster.assetId"
        asset-type="MONSTER"
        @pinned="open = false"
      />
    </template>
    <ContentOriginNote
      v-if="monster"
      :campaign-id="campaignId"
      :asset-id="monster.assetId"
    />
    <MonsterContent
      :campaign-id="campaignId"
      :monster-id="monsterId"
    />
    <ContentLicenseNote
      v-if="monster"
      :campaign-id="campaignId"
      :asset-id="monster.assetId"
    />
    <template #footer>
      <BaseButton
        v-if="editTo && monster?.view === 'FULL'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("monsters.actions.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
