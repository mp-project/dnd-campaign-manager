<script setup lang="ts">
/**
 * `…/storylines/:storyline/szenen/:section`: the dialog of a scene over the list. Closing goes back
 * to the list with its filters.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import StorylineSectionDialog from "../components/StorylineSectionDialog.vue";
import { storylinesRoutes } from "../routes";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
const idOf = (value: unknown) => (typeof value === "string" ? parseRefSegment(value)?.id : undefined);
const storylineId = computed(() => idOf(route.params.storyline));
const sectionId = computed(() => idOf(route.params.section));
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  storylineId.value && sectionId.value && !campaign.value?.readOnly && can("storylines.update")
    ? storylinesRoutes(String(route.params.campaign), route.query).editSection(storylineId.value, sectionId.value)
    : undefined,
);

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
    :edit-to="editTo"
  />
</template>
