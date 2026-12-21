<script setup lang="ts">
/**
 * Keeps the player to one campaign and one signed-in session: opening another campaign, or leaving
 * the signed-in shell (signing out, a public page), silences it. Pages without campaign (dashboard,
 * account) let it play on. Renders nothing.
 */
import { onBeforeUnmount, watch } from "vue";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import { useAudioPlayer } from "../player/store";

const player = useAudioPlayer();
const { campaignId } = useCurrentCampaign();

watch(campaignId, (id) => {
  if (id && player.campaignId && id !== player.campaignId) player.stopAll();
});
onBeforeUnmount(() => player.stopAll());
</script>

<template>
  <span hidden />
</template>
