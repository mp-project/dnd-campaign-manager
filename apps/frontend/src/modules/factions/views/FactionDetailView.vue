<script setup lang="ts">
/**
 * `…/fraktionen/:faction`: the dialog of a faction over the list. Closing goes back to the list with its
 * filters, so a link to a faction can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import FactionDialog from "../components/FactionDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const factionId = computed(() => (typeof route.params.faction === "string" ? parseRefSegment(route.params.faction)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) {
      void router.push({
        name: route.meta.area === "player" ? "player-factions" : "campaign-factions",
        params: { campaign: route.params.campaign },
        query: route.query,
      });
    }
  },
});
</script>

<template>
  <FactionDialog
    v-if="campaignId && factionId"
    v-model="open"
    :campaign-id="campaignId"
    :faction-id="factionId"
  />
</template>
