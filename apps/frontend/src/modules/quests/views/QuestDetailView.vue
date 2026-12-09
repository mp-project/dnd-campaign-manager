<script setup lang="ts">
/**
 * `…/quests/:quest`: the dialog of a quest over the list. Closing goes back to the list with its
 * filters, so a link to a quest can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import QuestDialog from "../components/QuestDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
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
  />
</template>
