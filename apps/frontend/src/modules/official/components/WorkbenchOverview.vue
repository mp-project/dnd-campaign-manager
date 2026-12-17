<script setup lang="ts">
/**
 * Start page of a workbench in place of the campaign overview: what the workbench is for, every part
 * of it that keeps official content (the compendium's kinds, monsters, the data tab) and the way back
 * to the ruleset's page, where versions are released.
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
const rulesetPage = computed(() => ({ name: "official-ruleset", params: { ruleset: toShortId(props.campaign.rulesetId) } }));
const breadcrumb = computed(() => [
  { label: t("official.title"), to: { name: "official" } },
  { label: rulesetName.value, to: rulesetPage.value },
  { label: t("official.workbench.chip") },
]);
</script>

<template>
  <PageHeader
    :title="t('official.workbench.title', { name: rulesetName })"
    icon="nav-inhalte"
    :subtitle="t('official.workbench.subtitle')"
    :breadcrumb="breadcrumb"
  >
    <template #actions>
      <BaseButton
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
    {{ t("official.workbench.notice") }}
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
