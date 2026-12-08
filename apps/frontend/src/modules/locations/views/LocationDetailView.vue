<script setup lang="ts">
/**
 * `…/orte/:location`: the dialog of a place over the list. Closing goes back to the list with its
 * filters, so a link to a place can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import LocationDialog from "../components/LocationDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  route.meta.area === "campaign" && can("locations.update") && !campaign.value?.readOnly
    ? { name: "campaign-locations-edit", params: { campaign: route.params.campaign, location: route.params.location }, query: route.query }
    : undefined,
);
const locationId = computed(() =>
  typeof route.params.location === "string" ? parseRefSegment(route.params.location)?.id : undefined,
);

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) {
      void router.push({
        name: route.meta.area === "player" ? "player-locations" : "campaign-locations",
        params: { campaign: route.params.campaign },
        query: route.query,
      });
    }
  },
});
</script>

<template>
  <LocationDialog
    v-if="campaignId && locationId"
    v-model="open"
    :campaign-id="campaignId"
    :location-id="locationId"
    :edit-to="editTo"
  />
</template>
