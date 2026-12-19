<script setup lang="ts">
/**
 * The list's window of one session: its body (`SessionContent`, also shown in peeks and pinned
 * windows) with the editor as second tab for those who may change it, and pinning it as a window.
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import ContentWindow from "@/components/content/ContentWindow.vue";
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
  /** Where the editor is, for those who may change it; without it no edit tab. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const format = useSessionFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => sessionQuery(id, props.sessionId));
const session = computed(() => query.data.value);
provideContentChain(() => session.value?.assetId);
</script>

<template>
  <ContentWindow
    v-model="open"
    :title="session ? `${format.label(session)} · ${session.name}` : t('sessions.dialog.title')"
    icon="nav-sessions"
    :edit-to="!session || (session.view === 'FULL' && session.state !== 'CANCELLED' && session.status !== 'ARCHIVED') ? editTo : undefined"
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
  </ContentWindow>
</template>
