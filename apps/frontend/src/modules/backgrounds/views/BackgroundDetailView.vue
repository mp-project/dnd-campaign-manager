<script setup lang="ts">
/**
 * `…/hintergruende/:background`: the background dialog over the list. Closing goes back to the list with its
 * filters, so a link to a background can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import BackgroundDialog from "../components/BackgroundDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const backgroundId = computed(() => (typeof route.params.background === "string" ? parseRefSegment(route.params.background)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: route.meta.area === "player" ? "player-backgrounds" : "campaign-backgrounds", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <BackgroundDialog
    v-if="campaignId && backgroundId"
    v-model="open"
    :campaign-id="campaignId"
    :background-id="backgroundId"
  />
</template>
