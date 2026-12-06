<script setup lang="ts">
/**
 * `…/klassen/:class`: the class dialog over the list. Closing goes back to the list with its
 * filters, so a link to a class can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import ClassDialog from "../components/ClassDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const classId = computed(() => (typeof route.params.class === "string" ? parseRefSegment(route.params.class)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: route.meta.area === "player" ? "player-classes" : "campaign-classes", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <ClassDialog
    v-if="campaignId && classId"
    v-model="open"
    :campaign-id="campaignId"
    :class-id="classId"
  />
</template>
