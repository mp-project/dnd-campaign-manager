<script setup lang="ts">
/** Campaign settings of the game master: head, one tab per section with its own address, the tab below. */
import { computed } from "vue";
import { useRoute } from "vue-router";

import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { provideUnsavedMarks } from "@/core/ui/unsavedMarks";

const { t } = useAppI18n();
const route = useRoute();
// The tab whose section holds unsaved input shows a dot.
provideUnsavedMarks();
const { campaign } = useCurrentCampaign();

const tabs = computed<TabItem[]>(() => [
  { id: "general", label: t("campaign-settings.tabs.general"), icon: "nav-kampagne", to: { name: "campaign-settings-general" } },
  { id: "table-rules", label: t("campaign-settings.tabs.tableRules"), icon: "orig-buch", to: { name: "campaign-settings-table-rules" } },
  { id: "player-rights", label: t("campaign-settings.tabs.playerRights"), icon: "ui-key", to: { name: "campaign-settings-player-rights" } },
]);
const subtitle = computed(() =>
  route.name === "campaign-settings-table-rules"
    ? t("campaign-settings.tableRules.subtitle")
    : route.name === "campaign-settings-player-rights"
      ? t("campaign-settings.playerRights.subtitle")
      : t("campaign-settings.general.subtitle"),
);
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("campaign-settings.title") },
]);
</script>

<template>
  <PageHeader
    :title="t('campaign-settings.title')"
    icon="nav-einstellungen"
    :subtitle="subtitle"
    :breadcrumb="breadcrumb"
  />
  <TabNav
    :tabs="tabs"
    :label="t('campaign-settings.tabs.label')"
  />
  <InfoNote
    v-if="campaign?.archivedAt"
    tone="warn"
    class="mb-4"
  >
    {{ t("campaign-settings.archive.readOnly") }}
  </InfoNote>
  <RouterView />
</template>
