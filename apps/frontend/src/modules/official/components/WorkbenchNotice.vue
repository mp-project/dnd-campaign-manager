<script setup lang="ts">
/**
 * In a workbench (a ruleset's official content, kept by every administrator): a chip in the top
 * bar saying so and leading to the official content, where versions are released.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

const { t } = useAppI18n();
const route = useRoute();
const { campaign } = useCurrentCampaign();
const shown = computed(() => route.meta.area === "campaign" && campaign.value?.kind === "WORKBENCH");
</script>

<template>
  <RouterLink
    v-if="shown"
    :to="{ name: 'official' }"
    class="shell-chip"
    :title="t('official.workbench.notice')"
    data-track="official.workbench.notice"
  >
    <Icon
      name="nav-inhalte"
      :size="20"
      class="text-gold-light"
    />
    <span class="hidden md:inline">{{ t("official.workbench.chip") }}</span>
    <span class="sr-only md:hidden">{{ t("official.workbench.chip") }}</span>
  </RouterLink>
</template>
