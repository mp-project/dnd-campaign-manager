<script setup lang="ts">
/**
 * `…/fraktionen/:faction`: the dialog of a faction over the list. Closing goes back to the list with its
 * filters, so a link to a faction can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import FactionDialog from "../components/FactionDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  route.meta.area === "campaign" && can("factions.update") && !campaign.value?.readOnly
    ? { name: "campaign-factions-edit", params: { campaign: route.params.campaign, faction: route.params.faction }, query: route.query }
    : undefined,
);
const factionId = computed(() => (typeof route.params.faction === "string" ? parseRefSegment(route.params.faction)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) {
      void router.push({
        name: route.meta.area === "player" ? "player-factions" : "campaign-factions",
        params: { campaign: route.params.campaign },
        query: route.query,
      });
    }
  },
});
</script>

<template>
  <FactionDialog
    v-if="campaignId && factionId"
    v-model="open"
    :campaign-id="campaignId"
    :faction-id="factionId"
    :edit-to="editTo"
  />
</template>
