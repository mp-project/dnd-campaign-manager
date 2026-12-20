<script setup lang="ts">
/**
 * Start page of a workbench, an official campaign or the official library in place of the campaign
 * overview: what it is for, every part of it the navigation offers (each kind of content, the data
 * tab) and the way back: a workbench to its ruleset's page, where versions are released; an official
 * campaign to the official campaigns, with publishing it as an official campaign package; the
 * official library to the official content.
 */
import { toShortId } from "@dnd/contracts";
import { computed } from "vue";

import GridCard from "@/components/data/GridCard.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import type { Campaign } from "@/core/campaign/campaign";
import { useRuleset } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { type NavLink, useNavigation } from "@/core/navigation/navigation";
import { offerPageOptions } from "@/core/ui/pageOptions";

const props = defineProps<{ campaign: Campaign }>();

const { t } = useAppI18n();
const ruleset = useRuleset(() => props.campaign.rulesetId);
const { campaignEntries } = useNavigation();

/** Every part of the workbench the navigation offers, the overview itself left out. */
const parts = computed<NavLink[]>(() =>
  campaignEntries.value
    .flatMap((entry) => (entry.kind === "link" ? [entry.link] : entry.kind === "group" ? entry.links : []))
    .filter((link) => link.id !== "campaign-overview")
    .map((link) =>
      link.id === "campaign-settings"
        ? { ...link, label: t("official.workbench.data"), to: { name: "campaign-settings-data" } }
        : link,
    ),
);
const rulesetName = computed(() => ruleset.data.value?.name ?? "");
const official = computed(() => props.campaign.kind === "OFFICIAL");
const library = computed(() => props.campaign.kind === "LIBRARY");
const publishTarget = computed(() => ({
  name: "marketplace-publish",
  query: { kampagne: props.campaign.id, art: "CAMPAIGN", zurueck: "/offiziell/kampagnen" },
}));
const rulesetPage = computed(() => ({ name: "official-ruleset", params: { ruleset: toShortId(props.campaign.rulesetId) } }));
const breadcrumb = computed(() =>
  library.value
    ? [{ label: t("official.title"), to: { name: "official" } }, { label: t("official.library.chip") }]
    : official.value
    ? [
        { label: t("official.title"), to: { name: "official" } },
        { label: t("official.tabs.campaigns"), to: { name: "official-campaigns" } },
        { label: props.campaign.name },
      ]
    : [
        { label: t("official.title"), to: { name: "official" } },
        { label: rulesetName.value, to: rulesetPage.value },
        { label: t("official.workbench.chip") },
      ],
);
offerPageOptions("action", () => {
  if (official.value) return [{ id: "publish", label: t("official.campaigns.publish"), icon: "nav-marketplace", to: publishTarget.value }];
  return library.value ? [] : [{ id: "ruleset", label: t("official.workbench.toRuleset"), icon: "orig-buch", to: rulesetPage.value }];
});
</script>

<template>
  <PageHeader
    :title="library ? t('official.library.chip') : official ? campaign.name : t('official.workbench.title', { name: rulesetName })"
    icon="nav-inhalte"
    :subtitle="library ? t('official.library.subtitle') : official ? t('official.campaigns.overviewSubtitle', { name: rulesetName }) : t('official.workbench.subtitle')"
    :breadcrumb="breadcrumb"
  >
    <template #actions>
      <BaseButton
        v-if="official"
        variant="secondary"
        icon="nav-marketplace"
        :to="publishTarget"
        data-track="official.campaign.publishOverview"
      >
        {{ t("official.campaigns.publish") }}
      </BaseButton>
      <BaseButton
        v-else-if="!library"
        variant="secondary"
        icon="orig-buch"
        :to="rulesetPage"
        data-track="official.workbench.ruleset"
      >
        {{ t("official.workbench.toRuleset") }}
      </BaseButton>
    </template>
  </PageHeader>
  <InfoNote class="mb-5">
    {{ library ? t("official.library.notice") : official ? t("official.campaigns.notice") : t("official.workbench.notice") }}
  </InfoNote>
  <section
    :aria-label="t('official.workbench.parts')"
    class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
  >
    <GridCard
      v-for="part in parts"
      :key="part.id"
      :title="part.label"
      :icon="part.icon"
      :to="part.to"
    />
  </section>
</template>
