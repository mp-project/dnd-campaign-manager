<script setup lang="ts">
/**
 * `…/quests/:quest`: the dialog of a quest over the list. Closing goes back to the list with its
 * filters, so a link to a quest can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import QuestDialog from "../components/QuestDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  route.meta.area === "campaign" && can("quests.update") && !campaign.value?.readOnly
    ? { name: "campaign-quests-edit", params: { campaign: route.params.campaign, quest: route.params.quest }, query: route.query }
    : undefined,
);
const questId = computed(() => (typeof route.params.quest === "string" ? parseRefSegment(route.params.quest)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) {
      void router.push({
        name: route.meta.area === "player" ? "player-quests" : "campaign-quests",
        params: { campaign: route.params.campaign },
        query: route.query,
      });
    }
  },
});
</script>

<template>
  <QuestDialog
    v-if="campaignId && questId"
    v-model="open"
    :campaign-id="campaignId"
    :quest-id="questId"
    :edit-to="editTo"
  />
</template>
