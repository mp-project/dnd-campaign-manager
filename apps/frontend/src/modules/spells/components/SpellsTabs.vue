<script setup lang="ts">
/**
 * The two tabs of the spells page, each with its own address: the spells and the spell lists.
 * The filters of one tab don't carry over to the other.
 */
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
  { id: "spells", label: t("spells.tabs.spells"), icon: "nav-zauber", to: at(player.value ? "player-spells" : "campaign-spells") },
  { id: "lists", label: t("spells.tabs.lists"), icon: "orig-buch", to: at(player.value ? "player-spell-lists" : "campaign-spell-lists") },
]);
</script>

<template>
  <TabNav
    :tabs="tabs"
    :label="t('spells.tabs.label')"
    class="mb-4"
  />
</template>
