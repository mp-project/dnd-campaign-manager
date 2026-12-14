<script setup lang="ts">
/**
 * The list's dialog of one session: its body (`SessionContent`, also shown in peeks and pinned
 * windows) with "Bearbeiten" for those who may change it, and pinning it as a window.
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useAppI18n } from "@/core/i18n";

import { useSessionFormat } from "../format";
import { sessionQuery } from "../queries";
import SessionContent from "./SessionContent.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  sessionId: string;
  /** Where the editor is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const format = useSessionFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => sessionQuery(id, props.sessionId));
const session = computed(() => query.data.value);
provideContentChain(() => session.value?.assetId);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="session ? `${format.label(session)} · ${session.name}` : t('sessions.dialog.title')"
    width="720px"
  >
    <template
      v-if="session"
      #actions
    >
      <PinContentButton
        :asset-id="session.assetId"
        asset-type="SESSION"
        @pinned="open = false"
      />
    </template>
    <SessionContent
      :campaign-id="campaignId"
      :session-id="sessionId"
    />
    <template #footer>
      <BaseButton
        v-if="editTo && session?.view === 'FULL' && session.state !== 'CANCELLED' && session.status !== 'ARCHIVED'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("sessions.actions.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
