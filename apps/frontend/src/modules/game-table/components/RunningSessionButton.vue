<script setup lang="ts">
/**
 * In the top bars while a session runs: for who leads it the way back to its game table, for its
 * players to the board, from everywhere in the app. With several campaigns the one just open comes first.
 */
import { toRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { mySessionsQuery } from "@/modules/sessions/queries";

const { t } = useAppI18n();
const route = useRoute();
const { campaignId } = useCurrentCampaign();
const sessions = useQuery(mySessionsQuery);
const running = computed(() => {
  const all = (sessions.data.value?.upcoming ?? []).filter((session) => session.state === "RUNNING");
  return all.find((session) => session.campaign.id === campaignId.value) ?? all[0];
});
const target = computed(() => (running.value?.manages && route.meta.area !== "player" ? "game-table" : "player-board"));
const label = computed(() => (running.value ? t("game-table.run.backTo", { name: running.value.name, campaign: running.value.campaign.name }) : ""));
</script>

<template>
  <RouterLink
    v-if="running && route.name !== target"
    :to="{ name: target, params: { campaign: toRefSegment(running.campaign.id, running.campaign.slug) } }"
    class="shell-chip border-gold! max-md:w-10 max-md:justify-center max-md:px-0!"
    :aria-label="label"
    :title="label"
    data-track="game-table.running.open"
  >
    <span
      class="size-2 shrink-0 rounded-full max-md:hidden bg-gold-light motion-safe:animate-pulse"
      aria-hidden="true"
    />
    <Icon
      name="nav-spielbrett"
      :size="20"
      class="shrink-0 text-gold-light"
    />
    <span class="max-lg:hidden">{{ t("game-table.run.toTable") }}</span>
  </RouterLink>
</template>
