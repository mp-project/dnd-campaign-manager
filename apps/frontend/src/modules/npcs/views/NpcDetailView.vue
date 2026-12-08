<script setup lang="ts">
/**
 * `…/personen/:npc`: the dialog of a person over the list. Closing goes back to the list with its
 * filters, so a link to a person can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import NpcDialog from "../components/NpcDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const npcId = computed(() => (typeof route.params.npc === "string" ? parseRefSegment(route.params.npc)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) {
      void router.push({
        name: route.meta.area === "player" ? "player-npcs" : "campaign-npcs",
        params: { campaign: route.params.campaign },
        query: route.query,
      });
    }
  },
});
</script>

<template>
  <NpcDialog
    v-if="campaignId && npcId"
    v-model="open"
    :campaign-id="campaignId"
    :npc-id="npcId"
  />
</template>
