<script setup lang="ts">
/**
 * `…/storylines/:storyline`: the dialog of a storyline over the list. Closing goes back to the list
 * with its filters, so a link can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import StorylineDialog from "../components/StorylineDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const storylineId = computed(() => (typeof route.params.storyline === "string" ? parseRefSegment(route.params.storyline)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: "campaign-storylines", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <StorylineDialog
    v-if="campaignId && storylineId"
    v-model="open"
    :campaign-id="campaignId"
    :storyline-id="storylineId"
  />
</template>
