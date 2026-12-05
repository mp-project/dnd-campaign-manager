<script setup lang="ts">
/**
 * `…/talente/:feat`: the feat dialog over the list. Closing goes back to the list with its
 * filters, so a link to a feat can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import FeatDialog from "../components/FeatDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const featId = computed(() => (typeof route.params.feat === "string" ? parseRefSegment(route.params.feat)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: route.meta.area === "player" ? "player-feats" : "campaign-feats", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <FeatDialog
    v-if="campaignId && featId"
    v-model="open"
    :campaign-id="campaignId"
    :feat-id="featId"
  />
</template>
