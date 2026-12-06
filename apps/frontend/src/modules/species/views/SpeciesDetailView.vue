<script setup lang="ts">
/**
 * `…/spezies/:species`: the species dialog over the list. Closing goes back to the list with its
 * filters, so a link to a species can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import SpeciesDialog from "../components/SpeciesDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const speciesId = computed(() => (typeof route.params.species === "string" ? parseRefSegment(route.params.species)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: route.meta.area === "player" ? "player-species" : "campaign-species", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <SpeciesDialog
    v-if="campaignId && speciesId"
    v-model="open"
    :campaign-id="campaignId"
    :species-id="speciesId"
  />
</template>
