<script setup lang="ts">
/**
 * The list's dialog of one storyline: its body (`StorylineContent`, also shown in peeks and pinned
 * windows) with "Bearbeiten" and "Szene hinzufügen" for those who may change it, and pinning it as a
 * window (the dialog closes).
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useAppI18n } from "@/core/i18n";

import { storylineQuery } from "../queries";
import StorylineContent from "./StorylineContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  storylineId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
  /** Where a new scene is written, for those who may create one. */
  addSceneTo?: RouteLocationRaw;
  /** The storyline's canvas. */
  canvasTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const query = useCampaignQuery(() => props.campaignId, (id) => storylineQuery(id, props.storylineId));
const storyline = computed(() => query.data.value);
// Scenes named inside don't open this storyline again.
provideContentChain(() => storyline.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="storyline?.name ?? t('storylines.dialog.title')"
    width="760px"
  >
    <template
      v-if="storyline"
      #actions
    >
      <PinContentButton
        :asset-id="storyline.assetId"
        asset-type="STORYLINE"
        @pinned="open = false"
      />
    </template>
    <StorylineContent
      :campaign-id="campaignId"
      :storyline-id="storylineId"
    />
    <template #footer>
      <div
        v-if="storyline && storyline.status !== 'ARCHIVED' && (editTo || addSceneTo || canvasTo)"
        class="flex flex-wrap gap-2"
      >
        <BaseButton
          v-if="canvasTo"
          icon="orig-ebenen"
          :to="canvasTo"
        >
          {{ t("storylines.actions.canvas") }}
        </BaseButton>
        <BaseButton
          v-if="editTo"
          icon="aktion-bearbeiten"
          :to="editTo"
        >
          {{ t("storylines.actions.edit") }}
        </BaseButton>
        <BaseButton
          v-if="addSceneTo"
          icon="aktion-hinzufuegen"
          :to="addSceneTo"
        >
          {{ t("storylines.actions.addScene") }}
        </BaseButton>
      </div>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
