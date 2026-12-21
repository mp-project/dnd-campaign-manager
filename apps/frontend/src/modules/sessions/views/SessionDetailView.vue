<script setup lang="ts">
/**
 * `…/sessions/:session`: the dialog of a session over the list. Closing goes back to the list, so a
 * link to a session (letters and mails use it) can be shared and the back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import SessionDialog from "../components/SessionDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
const editTo = computed(() =>
  route.meta.area === "campaign" && can("sessions.update") && !campaign.value?.readOnly
    ? { name: "campaign-sessions-edit", params: { campaign: route.params.campaign, session: route.params.session }, query: route.query }
    : undefined,
);
const sessionId = computed(() => (typeof route.params.session === "string" ? parseRefSegment(route.params.session)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) {
      void router.push({
        name: route.meta.area === "player" ? "player-sessions" : "campaign-sessions",
        params: { campaign: route.params.campaign },
        query: route.query,
      });
    }
  },
});
</script>

<template>
  <SessionDialog
    v-if="campaignId && sessionId"
    v-model="open"
    :campaign-id="campaignId"
    :session-id="sessionId"
    :edit-to="editTo"
  />
</template>
