<script setup lang="ts">
/**
 * `…/talente/:feat`: the feat window beside the list. Closing goes back to the list with its
 * filters, so a link to a feat can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import FeatDialog from "../components/FeatDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  route.meta.area === "campaign" && can("feats.update") && !campaign.value?.readOnly
    ? { name: "campaign-feats-edit", params: { campaign: route.params.campaign, feat: route.params.feat }, query: route.query }
    : undefined,
);
const featId = computed(() => (typeof route.params.feat === "string" ? parseRefSegment(route.params.feat)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: route.meta.area === "player" ? "player-feats" : "campaign-feats", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <FeatDialog
    v-if="campaignId && featId"
    v-model="open"
    :campaign-id="campaignId"
    :feat-id="featId"
    :edit-to="editTo"
  />
</template>
