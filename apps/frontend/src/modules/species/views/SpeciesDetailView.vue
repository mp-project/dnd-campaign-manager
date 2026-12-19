<script setup lang="ts">
/**
 * `…/spezies/:species`: the species window beside the list. Closing goes back to the list with its
 * filters, so a link to a species can be shared and the browser's back button closes it.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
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
/** Where the variants of the species are written, for the same viewers. */
const variantEditTo = computed(() => {
  if (!editTo.value) return undefined;
  return (variantId: string | null, group?: string) =>
    variantId
      ? { name: "campaign-species-variant-edit", params: { campaign: route.params.campaign, species: route.params.species, variant: toRefSegment(variantId) }, query: route.query }
      : { name: "campaign-species-variant-new", params: { campaign: route.params.campaign, species: route.params.species }, query: { ...route.query, ...(group ? { gruppe: group } : {}) } };
});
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
    :variant-edit-to="variantEditTo"
  />
</template>
