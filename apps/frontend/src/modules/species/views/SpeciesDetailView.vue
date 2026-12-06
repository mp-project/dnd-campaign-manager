<script setup lang="ts">
/**
 * `…/spezies/:species`: the species dialog over the list. Closing goes back to the list with its
 * filters, so a link to a species can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import SpeciesDialog from "../components/SpeciesDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  route.meta.area === "campaign" && can("species.update") && !campaign.value?.readOnly
    ? { name: "campaign-species-edit", params: { campaign: route.params.campaign, species: route.params.species }, query: route.query }
    : undefined,
);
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
    :edit-to="editTo"
  />
</template>
