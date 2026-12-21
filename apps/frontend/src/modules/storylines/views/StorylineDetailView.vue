<script setup lang="ts">
/**
 * `…/storylines/:storyline`: the dialog of a storyline over the list. Closing goes back to the list
 * with its filters, so a link can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import StorylineDialog from "../components/StorylineDialog.vue";
import { storylinesRoutes } from "../routes";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
const storylineId = computed(() => (typeof route.params.storyline === "string" ? parseRefSegment(route.params.storyline)?.id : undefined));
const routes = computed(() => storylinesRoutes(String(route.params.campaign), route.query));
const writable = computed(() => !!storylineId.value && !campaign.value?.readOnly);
/** Game master and editors open the editors from here, unless the campaign is read-only. */
const editTo = computed(() => (writable.value && can("storylines.update") ? routes.value.editStoryline(storylineId.value ?? "") : undefined));
const addSceneTo = computed(() => (writable.value && can("storylines.create") ? routes.value.newSection(storylineId.value ?? "") : undefined));
const canvasTo = computed(() => (storylineId.value ? routes.value.board(storylineId.value) : undefined));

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
    :edit-to="editTo"
    :add-scene-to="addSceneTo"
    :canvas-to="canvasTo"
  />
</template>
