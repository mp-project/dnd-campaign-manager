<script setup lang="ts">
/**
 * `…/storylines/:storyline/szenen/:section`: the dialog of a scene over the list. Closing goes back
 * to the list with its filters.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import StorylineSectionDialog from "../components/StorylineSectionDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const idOf = (value: unknown) => (typeof value === "string" ? parseRefSegment(value)?.id : undefined);
const storylineId = computed(() => idOf(route.params.storyline));
const sectionId = computed(() => idOf(route.params.section));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: "campaign-storylines", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <StorylineSectionDialog
    v-if="campaignId && storylineId && sectionId"
    v-model="open"
    :campaign-id="campaignId"
    :storyline-id="storylineId"
    :section-id="sectionId"
  />
</template>
