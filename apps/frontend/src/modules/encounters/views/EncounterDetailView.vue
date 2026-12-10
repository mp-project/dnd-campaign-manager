<script setup lang="ts">
/**
 * `…/encounter/:encounter`: the dialog of an encounter over the list. Closing goes back to the list with its
 * filters, so a link to an encounter can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import EncounterDialog from "../components/EncounterDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const encounterId = computed(() => (typeof route.params.encounter === "string" ? parseRefSegment(route.params.encounter)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) {
      void router.push({
        name: route.meta.area === "player" ? "player-encounters" : "campaign-encounters",
        params: { campaign: route.params.campaign },
        query: route.query,
      });
    }
  },
});
</script>

<template>
  <EncounterDialog
    v-if="campaignId && encounterId"
    v-model="open"
    :campaign-id="campaignId"
    :encounter-id="encounterId"
  />
</template>
