<script setup lang="ts">
/** Campaign settings of the game master: head, one tab per section with its own address, the tab below. */
import { computed } from "vue";
import { useRoute } from "vue-router";

import PageHeader from "@/components/page/PageHeader.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { provideUnsavedMarks } from "@/core/ui/unsavedMarks";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

const { t } = useAppI18n();
const route = useRoute();
// The tab whose section holds unsaved input shows a dot.
provideUnsavedMarks();
const { campaign } = useCurrentCampaign();
const { can } = useCan();

/** Editors reach only the data tab; the others are the game master's. */
const tabs = computed<TabItem[]>(() => [
  ...(can("campaignSettings.update") ? settingsTabs.value : []),
  ...(can("importExport.export")
    ? [{ id: "data", label: t("campaign-settings.tabs.data"), icon: "ui-database", to: { name: "campaign-settings-data" } } as const]
    : []),
]);
const settingsTabs = computed<TabItem[]>(() => [
  { id: "general", label: t("campaign-settings.tabs.general"), icon: "nav-kampagne", to: { name: "campaign-settings-general" } },
  { id: "table-rules", label: t("campaign-settings.tabs.tableRules"), icon: "orig-buch", to: { name: "campaign-settings-table-rules" } },
  { id: "player-rights", label: t("campaign-settings.tabs.playerRights"), icon: "ui-key", to: { name: "campaign-settings-player-rights" } },
  { id: "reputation", label: t("campaign-settings.tabs.reputation"), icon: "ui-scale", to: { name: "campaign-settings-reputation" } },
  { id: "party", label: t("campaign-settings.tabs.party"), icon: "ui-users", to: { name: "campaign-settings-party" } },
  { id: "progression", label: t("campaign-settings.tabs.progression"), icon: "ui-star", to: { name: "campaign-settings-progression" } },
]);
const subtitle = computed(() =>
  route.name === "campaign-settings-table-rules"
    ? t("campaign-settings.tableRules.subtitle")
    : route.name === "campaign-settings-player-rights"
      ? t("campaign-settings.playerRights.subtitle")
      : route.name === "campaign-settings-reputation"
        ? t("campaign-settings.reputation.subtitle")
        : route.name === "campaign-settings-party"
          ? t("campaign-settings.party.subtitle")
          : route.name === "campaign-settings-progression"
            ? t("campaign-settings.progression.subtitle")
            : route.name === "campaign-settings-data"
              ? t("campaign-settings.data.subtitle")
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
  <CampaignReadOnlyNote class="mb-4" />
  <RouterView />
</template>
