<script setup lang="ts">
/** The ways to look at the places, each with its own address: the tree, the atlas and (game master and editors) the board. */
import { computed } from "vue";
import { useRoute } from "vue-router";

import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

const { t } = useAppI18n();
const route = useRoute();
const { segment } = useCurrentCampaign();
const player = computed(() => route.meta.area === "player");
const at = (name: string) => ({ name, params: { campaign: segment.value ?? "" } });

const tabs = computed<TabItem[]>(() => [
  { id: "list", label: t("locations.tabs.list"), icon: "ui-list", to: at(player.value ? "player-locations" : "campaign-locations") },
  { id: "atlas", label: t("locations.tabs.atlas"), icon: "ui-map", to: at(player.value ? "player-locations-atlas" : "campaign-locations-atlas") },
  ...(player.value ? [] : [{ id: "board", label: t("locations.tabs.board"), icon: "orig-ebenen" as const, to: at("campaign-locations-board") }]),
]);
</script>

<template>
  <TabNav
    :tabs="tabs"
    :label="t('locations.tabs.label')"
    class="mb-4"
  />
</template>
