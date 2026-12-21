<script setup lang="ts">
/**
 * In a workbench (a ruleset's rule content), an official campaign or the official library, all kept
 * by every administrator: a chip in the top bar saying so and leading to the official area.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

const { t } = useAppI18n();
const route = useRoute();
const { campaign } = useCurrentCampaign();
const kind = computed(() => (route.meta.area === "campaign" ? campaign.value?.kind : undefined));
const variant = computed(() =>
  kind.value === "WORKBENCH"
    ? "workbench"
    : kind.value === "OFFICIAL"
      ? "campaigns"
      : kind.value === "LIBRARY" && campaign.value?.isOwner === false
        ? "library"
        : null,
);
const chip = computed(() =>
  variant.value === "campaigns" ? t("official.campaigns.chip") : variant.value === "library" ? t("official.library.chip") : t("official.workbench.chip"),
);
const notice = computed(() =>
  variant.value === "campaigns" ? t("official.campaigns.notice") : variant.value === "library" ? t("official.library.notice") : t("official.workbench.notice"),
);
</script>

<template>
  <RouterLink
    v-if="variant"
    :to="{ name: variant === 'campaigns' ? 'official-campaigns' : 'official' }"
    class="shell-chip"
    :title="notice"
    data-track="official.workbench.notice"
  >
    <Icon
      name="nav-inhalte"
      :size="20"
      class="text-gold-light"
    />
    <span class="hidden md:inline">{{ chip }}</span>
    <span class="sr-only md:hidden">{{ chip }}</span>
  </RouterLink>
</template>
