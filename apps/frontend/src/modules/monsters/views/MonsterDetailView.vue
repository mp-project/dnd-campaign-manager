<script setup lang="ts">
/**
 * `…/monster/:monster`: the dialog of a monster over the list. Closing goes back to the list with its
 * filters, so a link to a monster can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import MonsterDialog from "../components/MonsterDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  route.meta.area === "campaign" && can("monsters.update") && !campaign.value?.readOnly
    ? { name: "campaign-monsters-edit", params: { campaign: route.params.campaign, monster: route.params.monster }, query: route.query }
    : undefined,
);
const monsterId = computed(() => (typeof route.params.monster === "string" ? parseRefSegment(route.params.monster)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) {
      void router.push({
        name: route.meta.area === "player" ? "player-monsters" : "campaign-monsters",
        params: { campaign: route.params.campaign },
        query: route.query,
      });
    }
  },
});
</script>

<template>
  <MonsterDialog
    v-if="campaignId && monsterId"
    v-model="open"
    :campaign-id="campaignId"
    :monster-id="monsterId"
    :edit-to="editTo"
  />
</template>
