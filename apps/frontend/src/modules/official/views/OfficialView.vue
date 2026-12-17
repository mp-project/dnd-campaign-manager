<script setup lang="ts">
/**
 * „Offizielle Inhalte“ (`/offiziell`, administrators), in tabs like the library: „Inhalte“ (each
 * ruleset's workbench, where the official rule content and monsters and any other kind are kept),
 * „Kampagnen“ (official campaigns, published as official campaign packages), „Pakete“ (every
 * official marketplace package with its versions and whether new campaigns are offered it) and
 * „Regelwerke“ (the rulesets with their versions). The tab's primary action sits in the header.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { useAppI18n } from "@/core/i18n";

const { t } = useAppI18n();
const route = useRoute();

const tabs = computed<TabItem[]>(() => [
  { id: "contents", label: t("official.tabs.contents"), icon: "nav-kompendium", to: { name: "official" } },
  { id: "campaigns", label: t("official.tabs.campaigns"), icon: "nav-kampagne", to: { name: "official-campaigns" } },
  { id: "packages", label: t("official.tabs.packages"), icon: "nav-marketplace", to: { name: "official-packages" } },
  { id: "rulesets", label: t("official.tabs.rulesets"), icon: "nav-regelwerk", to: { name: "official-rulesets" } },
]);

const name = computed(() => String(route.name ?? ""));
const section = computed(() =>
  name.value.startsWith("official-campaign") ? "campaigns" : name.value === "official-packages" ? "packages" : name.value.startsWith("official-ruleset") ? "rulesets" : "contents",
);
const action = computed(() =>
  section.value === "campaigns"
    ? { label: t("official.campaigns.create"), icon: "aktion-hinzufuegen" as const, to: { name: "official-campaign-new" }, track: "official.campaign.new" }
    : section.value === "packages"
      ? { label: t("official.packages.publish"), icon: "nav-marketplace" as const, to: { name: "marketplace-publish", query: { zurueck: "/offiziell/pakete" } }, track: "official.package.publish" }
      : section.value === "rulesets"
        ? { label: t("official.rulesets.create"), icon: "aktion-hinzufuegen" as const, to: { name: "official-ruleset-new" }, track: "official.ruleset.new" }
        : null,
);
const subtitle = computed(() =>
  section.value === "campaigns"
    ? t("official.campaigns.subtitle")
    : section.value === "packages"
      ? t("official.packages.subtitle")
      : section.value === "rulesets"
        ? t("official.rulesets.subtitle")
        : t("official.subtitle"),
);
</script>

<template>
  <PageHeader
    :title="t('official.title')"
    icon="nav-inhalte"
    :subtitle="subtitle"
    :breadcrumb="[{ label: t('official.breadcrumb.account'), to: '/dashboard' }, { label: t('official.title') }]"
  >
    <template
      v-if="action"
      #actions
    >
      <BaseButton
        variant="primary"
        :icon="action.icon"
        :to="action.to"
        :data-track="action.track"
      >
        {{ action.label }}
      </BaseButton>
    </template>
  </PageHeader>
  <TabNav
    :tabs="tabs"
    :label="t('official.tabs.label')"
    class="mb-5"
  />
  <RouterView />
</template>
