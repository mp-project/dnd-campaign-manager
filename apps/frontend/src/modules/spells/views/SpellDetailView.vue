<script setup lang="ts">
/**
 * `…/zauber/:spell`: the spell dialog over the list. Closing goes back to the list with its
 * filters, so a link to a spell can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import SpellDialog from "../components/SpellDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaignId } = useCurrentCampaign();
const spellId = computed(() => (typeof route.params.spell === "string" ? parseRefSegment(route.params.spell)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: route.meta.area === "player" ? "player-spells" : "campaign-spells", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <SpellDialog
    v-if="campaignId && spellId"
    v-model="open"
    :campaign-id="campaignId"
    :spell-id="spellId"
  />
</template>
