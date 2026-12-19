<script setup lang="ts">
/**
 * `…/gegenstaende/:item`: the item window beside the list. Closing goes back to the list with its
 * filters, so a link to an item can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import ItemDialog from "../components/ItemDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  route.meta.area === "campaign" && can("items.update") && !campaign.value?.readOnly
    ? { name: "campaign-items-edit", params: { campaign: route.params.campaign, item: route.params.item }, query: route.query }
    : undefined,
);
const itemId = computed(() => (typeof route.params.item === "string" ? parseRefSegment(route.params.item)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: route.meta.area === "player" ? "player-items" : "campaign-items", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <ItemDialog
    v-if="campaignId && itemId"
    v-model="open"
    :campaign-id="campaignId"
    :item-id="itemId"
    :edit-to="editTo"
  />
</template>
